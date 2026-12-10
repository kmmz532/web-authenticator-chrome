/**
 * 拡張機能の保存先
 *
 * - セッション情報と暗号化Vault: chrome.storage.local
 * - 鍵のキャッシュ: 拡張機能のオリジンのIndexedDB（エクスポート不可の CryptoKey）
 * - 鍵のキャッシュの有効期限: chrome.storage.session（メモリ上のみ。ブラウザの終了で消える）
 *
 * chrome.storage には CryptoKey を保存できないため、鍵そのものはIndexedDBに置く。
 * 有効期限が chrome.storage.session にない場合（ブラウザの再起動後など）は、鍵を破棄する。
 */

import type { EncryptedVault } from '@web-authenticator/core/types';
import { API_ORIGIN } from '../config';
import type { PasskeyProtectedSecret } from '@web-authenticator/core/crypto/passkeyPrf';
import { BROWSER_LINK_PENDING_KEY, BROWSER_LINK_STATUS_KEY } from './browserLink';

export interface ExtensionSession {
  email: string;
  token: string;
  tokenExpiresAt: number;
  /** Vault暗号化鍵の導出用ソルト（Base64）。null の場合はメールアドレスから導出する */
  saltEnc: string | null;
  browserLinked?: boolean;
}

export const SESSION_KEY = `session:${API_ORIGIN}`;
const VAULT_KEY = `vault:${API_ORIGIN}`;
const KEY_EXPIRES_KEY = `keyExpiresAt:${API_ORIGIN}`;
/** パスキーで保護したマスターパスワード（ログアウトで削除する） */
const PASSKEY_KEY = `passkey:${API_ORIGIN}`;

const DB_NAME = 'web-authenticator-chrome';
const DB_VERSION = 1;
const KEY_STORE = 'keys';
const VAULT_KEY_ID = `vaultKey:${API_ORIGIN}`;

export async function getSession(): Promise<ExtensionSession | undefined> {
  const items = await chrome.storage.local.get(SESSION_KEY);
  return items[SESSION_KEY] as ExtensionSession | undefined;
}

export async function saveSession(session: ExtensionSession, expectedToken?: string): Promise<void> {
  await navigator.locks.request(VAULT_KEY, async () => {
    const current = await getSession();
    if (current?.token !== expectedToken) throw new Error('session_changed');
    if (!current) {
      await clearCachedKey();
      await chrome.storage.local.remove([VAULT_KEY, SHARED_VAULTS_KEY]);
    }
    await chrome.storage.local.set({ [SESSION_KEY]: session });
  });
}

export async function getEncryptedVault(): Promise<EncryptedVault | undefined> {
  const items = await chrome.storage.local.get(VAULT_KEY);
  return items[VAULT_KEY] as EncryptedVault | undefined;
}

export async function saveEncryptedVault(vault: EncryptedVault, token: string): Promise<void> {
  await navigator.locks.request(VAULT_KEY, async () => {
    if ((await getSession())?.token !== token) return;
    const cached = await getEncryptedVault();
    if (!cached || cached.updatedAt <= vault.updatedAt) {
      await chrome.storage.local.set({ [VAULT_KEY]: vault });
    }
  });
}

/** 共有Vaultの読み込みに必要な情報（端末内のキャッシュ） */
export interface StoredSharedVaults {
  /** 鍵Bで暗号化されたユーザー秘密鍵 */
  privateKeyBlob: string;
  memberships: { vaultId: string; wrappedKey: string; vault?: EncryptedVault }[];
}

const SHARED_VAULTS_KEY = `sharedVaults:${API_ORIGIN}`;

export async function getSharedVaults(): Promise<StoredSharedVaults | undefined> {
  const items = await chrome.storage.local.get(SHARED_VAULTS_KEY);
  return items[SHARED_VAULTS_KEY] as StoredSharedVaults | undefined;
}

export async function saveSharedVaults(value: StoredSharedVaults | undefined, token: string): Promise<void> {
  await navigator.locks.request(VAULT_KEY, async () => {
    if ((await getSession())?.token !== token) return;
    if (value) await chrome.storage.local.set({ [SHARED_VAULTS_KEY]: value });
    else await chrome.storage.local.remove(SHARED_VAULTS_KEY);
  });
}

/** ログアウト時にセッションと同期データを削除する。端末内に登録した暗号化済みアカウントは保持する。 */
export async function clearAll(expectedToken?: string): Promise<void> {
  await navigator.locks.request(VAULT_KEY, async () => {
    if ((await getSession())?.token !== expectedToken) return;
    await chrome.storage.local.remove([SESSION_KEY, VAULT_KEY, SHARED_VAULTS_KEY, PASSKEY_KEY]);
    await chrome.storage.session.remove([BROWSER_LINK_PENDING_KEY, BROWSER_LINK_STATUS_KEY]);
    await clearCachedKey();
  });
}

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(KEY_STORE)) {
        request.result.createObjectStore(KEY_STORE);
      }
    };
  });
}

async function runKeyStore<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openKeyDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(KEY_STORE, mode);
    const request = action(tx.objectStore(KEY_STORE));
    tx.onabort = () => {
      db.close();
      reject(tx.error ?? request.error ?? new Error('key_storage_aborted'));
    };
    tx.oncomplete = () => {
      db.close();
      resolve(request.result as T);
    };
  });
}

/** エクスポート不可の鍵を、有効期限付きでキャッシュする */
export async function saveCachedKey(key: CryptoKey, expiresAt: number, token: string): Promise<void> {
  if (key.extractable) throw new Error('Cached key must be non-extractable');
  await navigator.locks.request(VAULT_KEY, async () => {
    if ((await getSession())?.token !== token) throw new Error('session_changed');
    await runKeyStore('readwrite', (store) => store.put(key, VAULT_KEY_ID));
    await chrome.storage.session.set({ [KEY_EXPIRES_KEY]: expiresAt });
  });
}

/** 有効なキャッシュ済みの鍵を取得する（期限切れの場合は破棄して undefined を返す） */
export async function getCachedKey(): Promise<CryptoKey | undefined> {
  return navigator.locks.request(VAULT_KEY, async () => {
    const items = await chrome.storage.session.get(KEY_EXPIRES_KEY);
    const expiresAt = items[KEY_EXPIRES_KEY] as number | undefined;
    if (!expiresAt || expiresAt <= Date.now()) {
      await clearCachedKey();
      return undefined;
    }
    return runKeyStore<CryptoKey | undefined>('readonly', (store) => store.get(VAULT_KEY_ID));
  });
}

export async function deleteCachedKey(): Promise<void> {
  await navigator.locks.request(VAULT_KEY, clearCachedKey);
}

async function clearCachedKey(): Promise<void> {
  await chrome.storage.session.remove(KEY_EXPIRES_KEY);
  await runKeyStore('readwrite', (store) => store.delete(VAULT_KEY_ID));
}

export async function getPasskeySecret(): Promise<PasskeyProtectedSecret | undefined> {
  const items = await chrome.storage.local.get(PASSKEY_KEY);
  return items[PASSKEY_KEY] as PasskeyProtectedSecret | undefined;
}

export async function savePasskeySecret(secret: PasskeyProtectedSecret, expectedToken: string): Promise<void> {
  await navigator.locks.request(VAULT_KEY, async () => {
    if ((await getSession())?.token !== expectedToken) throw new Error('session_changed');
    await chrome.storage.local.set({ [PASSKEY_KEY]: secret });
  });
}

export async function deletePasskeySecret(): Promise<void> {
  await chrome.storage.local.remove(PASSKEY_KEY);
}
