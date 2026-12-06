/**
 * Web AuthenticatorのAPIクライアント（拡張機能用）
 *
 * 拡張機能はCookieによるセッションを使用せず、/api/auth/token で発行したトークンを
 * Authorization ヘッダーで送信する。
 */

import type { EncryptedVault } from '@web-authenticator/core/types';
import { BROWSER_LINK_API } from '@web-authenticator/core/browserLink';
import { API_BASE_URL } from '../config';
import type { ExtensionSession } from './storage';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export class ApiConnectionError extends Error {}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const url = new URL(path, API_BASE_URL);
  const res = await fetch(url, init).catch(() => {
    throw new ApiConnectionError();
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new ApiError(data.error || `HTTP ${res.status}`, res.status);
  }
  return data;
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** サーバーが拡張機能のオリジンを許可していないことによる拒否か（EXTENSION_ORIGINS 未登録） */
export function isOriginNotAllowed(err: unknown): boolean {
  return err instanceof ApiError && err.status === 403 && (err.message === 'Forbidden' || err.message.startsWith('CSRF'));
}

/** 鍵導出用のソルトを取得する */
export async function fetchSalts(email: string): Promise<{ saltAuth: string; saltEnc: string | null }> {
  const data = await postJson<{ salt_auth: string; salt_enc: string | null }>('/api/auth/salt', { email });
  return { saltAuth: data.salt_auth, saltEnc: data.salt_enc };
}

/** 認証用ハッシュでトークンを発行する */
export async function requestToken(email: string, authHash: string): Promise<{ token: string; expiresAt: number }> {
  const data = await postJson<{ token: string; expires_at: number }>('/api/auth/token', { email, auth_hash: authHash });
  return { token: data.token, expiresAt: data.expires_at };
}

export async function exchangeBrowserLinkCode(code: string, verifier: string): Promise<ExtensionSession> {
  const data = await request<{ token: string; expires_at: number; email: string; salt_enc: string | null }>(BROWSER_LINK_API, {
    method: 'PUT',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, verifier }),
  });
  return {
    email: data.email,
    token: data.token,
    tokenExpiresAt: data.expires_at,
    saltEnc: data.salt_enc,
    browserLinked: true,
  };
}

/** トークンを失効させる */
export async function revokeToken(token: string): Promise<void> {
  await request('/api/auth/token', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
}

/** 共有Vaultの参加情報 */
export interface SharedVaultMembership {
  vault_id: string;
  status: 'invited' | 'active';
  wrapped_key: string;
  key_version: number;
  updated_at: number;
}

function bearer(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}` };
}

/** 自分の鍵ペア（暗号化された秘密鍵）を取得する */
export async function fetchPrivateKeyBlob(token: string): Promise<string | null> {
  const data = await request<{ private_key_blob?: string | null }>('/api/account/keys', { method: 'GET', headers: bearer(token) });
  return data.private_key_blob ?? null;
}

/** 参加中・招待中の共有Vaultの一覧を取得する */
export async function listSharedVaults(token: string): Promise<SharedVaultMembership[]> {
  const data = await request<{ vaults: SharedVaultMembership[] }>('/api/shared-vaults', { method: 'GET', headers: bearer(token) });
  return data.vaults;
}

/** 共有Vault本体を取得する */
export async function pullSharedVault(token: string, id: string): Promise<EncryptedVault | null> {
  const data = await request<{ vault_data: string | null }>(`/api/shared-vaults/${encodeURIComponent(id)}`, {
    method: 'GET',
    headers: bearer(token),
  });
  return data.vault_data ? (JSON.parse(data.vault_data) as EncryptedVault) : null;
}

/** サーバーの暗号化Vaultを取得する */
export async function pullVault(token: string): Promise<EncryptedVault | null> {
  return (await pullVaultSnapshot(token)).vault;
}

export async function pullVaultSnapshot(token: string): Promise<{ vault: EncryptedVault | null; updatedAt: number }> {
  const data = await request<{ vault_data: string | null; updated_at: number }>('/api/vault', {
    method: 'GET',
    headers: bearer(token),
    cache: 'no-store',
  });
  return {
    vault: data.vault_data ? JSON.parse(data.vault_data) as EncryptedVault : null,
    updatedAt: data.updated_at,
  };
}

export async function pushPersonalVault(token: string, vault: EncryptedVault, baseUpdatedAt: number): Promise<void> {
  await request('/api/vault', {
    method: 'PUT',
    credentials: 'omit',
    headers: { ...bearer(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      vault_data: JSON.stringify(vault),
      updated_at: vault.updatedAt,
      base_updated_at: baseUpdatedAt,
    }),
  });
}
