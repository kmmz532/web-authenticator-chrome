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

async function cacheKey(key: CryptoKey): Promise<void> {
  if (KEY_CACHE_MINUTES <= 0) return;
  await saveCachedKey(key, Date.now() + KEY_CACHE_MINUTES * 60 * 1000);
}

/** サーバーからVaultを取得し、端末内のVaultより新しければ置き換える */
async function syncVault(session: ExtensionSession): Promise<EncryptedVault | undefined> {
  const local = await getEncryptedVault();
  const remote = await pullVault(session.token);
  if (remote && (!local || remote.updatedAt > local.updatedAt)) {
    await saveEncryptedVault(remote, session.token);
    return remote;
  }
  return local;
}

/** ログインしてトークンを取得し、Vaultを取得・復号する */
export async function login(rawEmail: string, password: string): Promise<UnlockedVault> {
  const email = normalizeEmail(rawEmail);
  const { saltAuth, saltEnc } = await fetchSalts(email);
  const authHash = await computeAuthHash(await deriveKeyA(password, base64ToUint8Array(saltAuth)));
  const { token, expiresAt } = await requestToken(email, authHash);

  const session: ExtensionSession = { email, token, tokenExpiresAt: expiresAt, saltEnc };
  await saveSession(session);

  const key = await deriveVaultKey(session, password);
  await syncVault(session);
  await syncSharedVaults(session.token).catch((err) => console.warn('Shared vault sync failed', err));
  const unlocked = await decryptAll(key);
  await cacheKey(key);
  return unlocked;
}

/**
 * パスワードでロックを解除する
 *
 * 端末内のVaultで復号できない場合（他端末でパスワードが変更された場合など）は例外を投げる。
 */
export async function unlock(password: string): Promise<UnlockedVault> {
  const session = await getSession();
  if (!session) throw new Error('not_logged_in');

  if (session.browserLinked && !(await getEncryptedVault())) {
    const remote = await syncVault(session);
    if (!remote) {
      // 空のVaultには復号でパスワードを検証できるデータがない。
      const unlocked = await login(session.email, password);
      await revokeToken(session.token).catch(() => undefined);
      return unlocked;
    }
  }
  const key = await deriveVaultKey(session, password);
  const unlocked = await decryptAll(key);
  await cacheKey(key);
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
 * トークンが無効な場合は 'session_expired' を投げる。
 */
export async function refresh(key: CryptoKey): Promise<UnlockedVault> {
  const session = await getSession();
  if (!session) throw new Error('not_logged_in');
  try {
    await syncVault(session);
    await syncSharedVaults(session.token);
    return await decryptAll(key);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) throw new Error('session_expired');
    throw err;
  }
}

/** ロックする（鍵のキャッシュを破棄する） */
export async function lock(): Promise<void> {
  clearHmacKeyCache();
  await deleteCachedKey();
}

/** ログアウトする（トークンを失効させ、端末内のデータを削除する） */
export async function logout(): Promise<void> {
  const session = await getSession();
  if (session) {
    await revokeToken(session.token).catch(() => undefined);
  }
  clearHmacKeyCache();
  await clearAll();
}

export async function hasSession(): Promise<boolean> {
  return Boolean(await getSession());
}
