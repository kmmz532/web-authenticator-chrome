/**
 * ログイン・ロック解除・同期
 */

import { computeAuthHash, deriveKeyA, deriveKeyB, deriveSaltEnc, base64ToUint8Array } from '@web-authenticator/core/crypto/keyDerivation';
import { decrypt } from '@web-authenticator/core/crypto/aesGcm';
import { clearHmacKeyCache } from '@web-authenticator/core/crypto/totp';
import type { EncryptedVault, SecretEntry, VaultPayload } from '@web-authenticator/core/types';
import { ApiError, fetchSalts, pullVault, requestToken, revokeToken } from './api';
import {
  clearAll,
  deleteCachedKey,
  getCachedKey,
  getEncryptedVault,
  getSession,
  saveCachedKey,
  saveEncryptedVault,
  saveSession,
  type ExtensionSession,
} from './storage';
import { KEY_CACHE_MINUTES } from '../config';
import { decryptSharedVaults, syncSharedVaults, type SharedVaultSection } from './sharedVaults';

export interface UnlockedVault {
  key: CryptoKey;
  /** 個人Vaultのシークレット */
  secrets: SecretEntry[];
  /** 参加中の共有Vault */
  shared: SharedVaultSection[];
}

/** 個人Vaultと共有Vaultを復号する */
async function decryptAll(key: CryptoKey): Promise<UnlockedVault> {
  const secrets = await decryptVault(await getEncryptedVault(), key);
  return { key, secrets, shared: await decryptSharedVaults(key) };
}

/** サーバー・端末のどちらにもVaultがあるか（ない場合、Web版で同期がオフになっている可能性がある） */
export async function hasVault(): Promise<boolean> {
  return Boolean(await getEncryptedVault());
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** パスワードからVault暗号化鍵（エクスポート不可）を導出する */
async function deriveVaultKey(session: Pick<ExtensionSession, 'email' | 'saltEnc'>, password: string): Promise<CryptoKey> {
  const saltEnc = session.saltEnc ? base64ToUint8Array(session.saltEnc) : await deriveSaltEnc(session.email);
  const raw = await deriveKeyB(password, saltEnc);
  return crypto.subtle.importKey('raw', raw as BufferSource, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function decryptVault(vault: EncryptedVault | undefined | null, key: CryptoKey): Promise<SecretEntry[]> {
  if (!vault) return [];
  const payload = JSON.parse(await decrypt(vault, key)) as VaultPayload;
  return payload.secrets || [];
}

async function cacheKey(key: CryptoKey, token: string): Promise<void> {
  if (KEY_CACHE_MINUTES <= 0) return;
  await saveCachedKey(key, Date.now() + KEY_CACHE_MINUTES * 60 * 1000, token);
}

/**
 * サーバーからVaultを取得し、端末内のVaultを置き換える
 *
 * 拡張機能はサーバーへ保存してから端末に反映するため、端末だけにある変更はない。
 * 更新時刻では比べない（他端末の時計が遅れていると、パスワード変更前の古い鍵の内容が残るため）。
 */
async function syncVault(session: ExtensionSession): Promise<EncryptedVault | undefined> {
  const local = await getEncryptedVault();
  const remote = await pullVault(session.token);
  if (remote && (!local || remote.iv !== local.iv || remote.ciphertext !== local.ciphertext)) {
    await saveEncryptedVault(remote, session.token);
    return remote;
  }
  return local;
}

/** ログインしてトークンを取得し、Vaultを取得・復号する */
export async function login(rawEmail: string, password: string, expectedToken?: string): Promise<UnlockedVault> {
  const email = normalizeEmail(rawEmail);
  const { saltAuth, saltEnc } = await fetchSalts(email);
  const authHash = await computeAuthHash(await deriveKeyA(password, base64ToUint8Array(saltAuth)));
  const { token, expiresAt } = await requestToken(email, authHash);

  const session: ExtensionSession = { email, token, tokenExpiresAt: expiresAt, saltEnc };
  try {
    const key = await deriveVaultKey(session, password);
    await saveSession(session, expectedToken);
    if (expectedToken) await revokeToken(expectedToken).catch(() => undefined);
    await syncVault(session);
    await syncSharedVaults(session.token).catch((err) => console.warn('Shared vault sync failed', err));
    const unlocked = await decryptAll(key);
    await cacheKey(key, token);
    return unlocked;
  } catch (error) {
    await clearAll(token).catch(() => undefined);
    await revokeToken(token).catch(() => undefined);
    throw error;
  }
}

export class SessionExpiredError extends Error {
  constructor(readonly token: string) {
    super('session_expired');
  }
}

/**
 * パスワードでロックを解除する
 *
 * 端末内のVaultで復号できない場合（他端末でパスワードが変更された場合など）は例外を投げる。
 */
export async function unlock(password: string): Promise<UnlockedVault> {
  const session = await getSession();
  if (!session) throw new Error('not_logged_in');
  if (session.tokenExpiresAt <= Date.now()) throw new SessionExpiredError(session.token);

  if (!(await getEncryptedVault())) {
    const remote = await syncVault(session).catch((error) => {
      if (error instanceof ApiError && error.status === 401) throw new SessionExpiredError(session.token);
      throw error;
    });
    if (!remote) {
      // 空のVaultには復号でパスワードを検証できるデータがない。
      return login(session.email, password, session.token);
    }
  }
  const key = await deriveVaultKey(session, password);
  const unlocked = await decryptAll(key);
  await cacheKey(key, session.token);
  return unlocked;
}

/** キャッシュ済みの鍵でロックを解除する（キャッシュがない場合は null） */
export async function unlockWithCachedKey(): Promise<UnlockedVault | null> {
  const key = await getCachedKey();
  if (!key) return null;
  try {
    return await decryptAll(key);
  } catch {
    await deleteCachedKey();
    return null;
  }
}

/**
 * サーバーと同期し、更新後の内容を返す
 *
 * トークンが無効な場合は SessionExpiredError を投げる。
 */
export async function refresh(key: CryptoKey): Promise<{ vault: UnlockedVault; sharedSyncFailed: boolean }> {
  const session = await getSession();
  if (!session) throw new Error('not_logged_in');
  try {
    await syncVault(session);
    let sharedSyncFailed = false;
    try {
      sharedSyncFailed = !(await syncSharedVaults(session.token));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) throw error;
      sharedSyncFailed = true;
    }
    return { vault: await decryptAll(key), sharedSyncFailed };
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) throw new SessionExpiredError(session.token);
    throw err;
  }
}

/** ロックする（鍵のキャッシュを破棄する） */
export async function lock(): Promise<void> {
  clearHmacKeyCache();
  await deleteCachedKey();
}

/** ログアウトする（トークンを失効させ、端末内のデータを削除する） */
export async function logout(expectedToken?: string): Promise<void> {
  const session = await getSession();
  if (expectedToken && session?.token !== expectedToken) return;
  clearHmacKeyCache();
  await clearAll(session?.token);
  if (session) {
    await revokeToken(session.token).catch(() => undefined);
  }
}

export async function hasSession(): Promise<boolean> {
  return Boolean(await getSession());
}
