/**
 * Web AuthenticatorのAPIクライアント（拡張機能用）
 *
 * 拡張機能はCookieによるセッションを使用せず、/api/auth/token で発行したトークンを
 * Authorization ヘッダーで送信する。トークンで利用できるのはVaultの取得のみ。
 */

import type { EncryptedVault } from '@web-authenticator/core/types';
import { API_BASE_URL } from '../config';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(new URL(path, API_BASE_URL), init);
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

/** トークンを失効させる */
export async function revokeToken(token: string): Promise<void> {
  await request('/api/auth/token', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
}

/** サーバーの暗号化Vaultを取得する */
export async function pullVault(token: string): Promise<EncryptedVault | null> {
  const data = await request<{ vault_data: string | null }>('/api/vault', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.vault_data ? (JSON.parse(data.vault_data) as EncryptedVault) : null;
}
