/**
 * 共有Vaultの取得と復号
 *
 * Web版と同じ手順で読み込む: 鍵Bでユーザー秘密鍵を復号し、秘密鍵で各Vaultの鍵を取り出して本体を復号する。
 * 拡張機能は読み取りのみを行う。招待中（未承諾）のVaultは対象外とする。
 */

import { decryptPrivateKey, unwrapVaultKey } from '@web-authenticator/core/crypto/userKeys';
import { decrypt } from '@web-authenticator/core/crypto/aesGcm';
import type { EncryptedVault, SecretEntry } from '@web-authenticator/core/types';
import { ApiError, fetchPrivateKeyBlob, listSharedVaults, pullSharedVault } from './api';
import { getSharedVaults, saveSharedVaults, type StoredSharedVaults } from './storage';

export interface SharedVaultSection {
  id: string;
  name: string;
  secrets: SecretEntry[];
}

/** サーバーから共有Vaultを取得して端末に保存する */
export async function syncSharedVaults(token: string): Promise<boolean> {
  const privateKeyBlob = await fetchPrivateKeyBlob(token);
  if (!privateKeyBlob) {
    await saveSharedVaults(undefined, token);
    return true;
  }

  const previous = await getSharedVaults();
  const memberships = (await listSharedVaults(token)).filter((m) => m.status === 'active');
  const stored: StoredSharedVaults = { privateKeyBlob, memberships: [] };
  let complete = true;

  for (const m of memberships) {
    let vault: EncryptedVault | undefined = previous?.memberships.find((p) => p.vaultId === m.vault_id)?.vault;
    try {
      const remote = await pullSharedVault(token, m.vault_id);
      // 拡張機能は共有Vaultへ書き込まないため、取得できた場合は常にサーバーの内容を使用する（鍵の更新後に古い内容を残さない）
      if (remote) vault = remote;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) throw err;
      complete = false;
    }
    stored.memberships.push({ vaultId: m.vault_id, wrappedKey: m.wrapped_key, vault });
  }

  await saveSharedVaults(stored, token);
  return complete;
}

/** 端末に保存した共有Vaultを復号する。復号できないVaultは除外する */
export async function decryptSharedVaults(vaultKeyB: CryptoKey): Promise<SharedVaultSection[]> {
  const stored = await getSharedVaults();
  if (!stored) return [];

  let privateKey: CryptoKey;
  try {
    privateKey = await decryptPrivateKey(stored.privateKeyBlob, vaultKeyB);
  } catch (err) {
    console.warn('Private key decryption failed', err);
    return [];
  }

  const sections: SharedVaultSection[] = [];
  for (const m of stored.memberships) {
    if (!m.vault) continue;
    try {
      const key = await unwrapVaultKey(m.wrappedKey, privateKey);
      const payload = JSON.parse(await decrypt(m.vault, key)) as { name?: string; secrets?: SecretEntry[] };
      sections.push({ id: m.vaultId, name: payload.name ?? '', secrets: payload.secrets || [] });
    } catch (err) {
      console.warn('Shared vault decryption failed', m.vaultId, err);
    }
  }
  return sections;
}
