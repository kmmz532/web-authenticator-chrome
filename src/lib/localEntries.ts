import { decrypt, type EncryptedBlob } from '@web-authenticator/core/crypto/aesGcm';
import type { SecretEntry } from '@web-authenticator/core/types';
import { getSession } from './storage';

async function getStorageKey(): Promise<string> {
  const session = await getSession();
  if (!session) throw new Error('not_logged_in');
  return `localEntries:${session.email}`;
}

async function readEntries(storageKey: string, key: CryptoKey): Promise<SecretEntry[]> {
  const values = await chrome.storage.local.get(storageKey);
  const encrypted = values[storageKey] as EncryptedBlob | undefined;
  return encrypted ? JSON.parse(await decrypt(encrypted, key)) as SecretEntry[] : [];
}

export async function loadLocalEntries(key: CryptoKey): Promise<SecretEntry[]> {
  return readEntries(await getStorageKey(), key);
}

export async function removeLocalEntries(key: CryptoKey, migrated: SecretEntry[]): Promise<void> {
  const storageKey = await getStorageKey();
  const current = await readEntries(storageKey, key);
  if (current.every((entry) => migrated.some((item) => item.id === entry.id))) {
    await chrome.storage.local.remove(storageKey);
  }
}
