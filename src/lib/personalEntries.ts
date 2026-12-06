import { decrypt, encrypt } from '@web-authenticator/core/crypto/aesGcm';
import { VAULT_FORMAT_VERSION, type SecretEntry, type VaultPayload } from '@web-authenticator/core/types';
import { VAULT_WRITE_ATTEMPTS } from '../config';
import { ApiError, pullVaultSnapshot, pushPersonalVault } from './api';
import { getSession, saveEncryptedVault } from './storage';

export type EntryDraft = Pick<SecretEntry, 'issuer' | 'accountName' | 'secret' | 'type' | 'counter'>;

export function createEntry(draft: EntryDraft): SecretEntry {
  const now = Date.now();
  return { ...draft, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
}

export async function syncEntries(key: CryptoKey, additions: SecretEntry[]): Promise<SecretEntry[]> {
  return updatePersonalVault(key, (current) => {
    const secrets = [...current];
    for (const addition of additions) {
      if (!secrets.some((entry) => entry.id === addition.id || (
        entry.secret === addition.secret && (entry.type ?? 'totp') === (addition.type ?? 'totp') &&
        entry.issuer === addition.issuer && entry.accountName === addition.accountName
      ))) secrets.push(addition);
    }
    return secrets.length === current.length ? current : secrets;
  });
}

export function advanceHotpCounter(key: CryptoKey, id: string, expectedCounter: number): Promise<SecretEntry[]> {
  return updatePersonalVault(key, (current) => {
    const entry = current.find((item) => item.id === id);
    if (entry?.type !== 'hotp') throw new Error('hotp_entry_missing');
    const counter = entry.counter ?? 0;
    if (!Number.isSafeInteger(counter) || counter < 0 || counter >= Number.MAX_SAFE_INTEGER) {
      throw new Error('invalid_hotp_counter');
    }
    // 他の端末ですでに進んでいた場合は、最新のカウンターを表示する。
    if (counter !== expectedCounter) return current;
    return current.map((item) => item.id === id
      ? { ...item, counter: counter + 1, updatedAt: Math.max(Date.now(), item.updatedAt + 1) }
      : item);
  });
}

async function updatePersonalVault(
  key: CryptoKey,
  update: (secrets: SecretEntry[]) => SecretEntry[],
): Promise<SecretEntry[]> {
  const session = await getSession();
  if (!session) throw new Error('not_logged_in');

  for (let attempt = 0; attempt < VAULT_WRITE_ATTEMPTS; attempt++) {
    const { vault, updatedAt } = await pullVaultSnapshot(session.token);
    const payload: VaultPayload = vault ? JSON.parse(await decrypt(vault, key)) : { secrets: [] };
    const current = payload.secrets ?? [];
    const secrets = update(current);
    if (secrets === current) {
      if (vault) await saveEncryptedVault(vault, session.token).catch(() => undefined);
      return current;
    }

    const encrypted = await encrypt(JSON.stringify({ ...payload, secrets }), key);
    const nextVault = {
      ...encrypted,
      version: VAULT_FORMAT_VERSION,
      updatedAt: Math.max(Date.now(), updatedAt + 1, (vault?.updatedAt ?? 0) + 1),
    };
    try {
      await pushPersonalVault(session.token, nextVault, updatedAt);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && attempt + 1 < VAULT_WRITE_ATTEMPTS) continue;
      throw error;
    }
    // サーバーに保存済みの場合、キャッシュの失敗で登録失敗とは表示しない。
    await saveEncryptedVault(nextVault, session.token).catch(() => undefined);
    return secrets;
  }
  throw new Error('vault_conflict');
}
