/**
 * パスキーによるロック解除（拡張機能用）
 *
 * Web版と同じく、パスキーの PRF 出力でマスターパスワードを暗号化して端末内に保存し、
 * 解除時に復号してパスワードでのロック解除を行う。
 * ポップアップは認証ダイアログが開くと閉じてしまうため、認証は専用のウィンドウ（passkey.html）で行う。
 */

import { protectWithNewPasskey, revealWithPasskey } from '@web-authenticator/core/crypto/passkeyPrf';
import { API_ORIGIN, PASSKEY_WINDOW_SIZE } from '../config';
import { deletePasskeySecret, getPasskeySecret, getSession, savePasskeySecret } from './storage';
import { unlock, type UnlockedVault } from './vault';

/** パスキーの RP ID（Web版と同じドメイン。manifest の host_permissions に含まれている必要がある） */
const RP_ID = new URL(API_ORIGIN).hostname;
const RP_NAME = 'Web Authenticator';

export type PasskeyWindowMode = 'register' | 'unlock';

export async function hasPasskey(): Promise<boolean> {
  return Boolean(await getPasskeySecret());
}

/**
 * マスターパスワードを確認してから、パスキーを登録する
 *
 * 誤ったパスワードを保護しないよう、先にそのパスワードでロックを解除できることを確認する。
 */
export async function registerPasskey(masterPassword: string): Promise<void> {
  const session = await getSession();
  if (!session) throw new Error('not_logged_in');
  await unlock(masterPassword);
  const verifiedSession = await getSession();
  if (!verifiedSession || verifiedSession.email !== session.email) throw new Error('session_changed');
  // Web版や他の端末の discoverable credential を上書きしないよう、登録ごとに独立したIDを使う。
  const userHandle = crypto.getRandomValues(new Uint8Array(32));
  const secret = await protectWithNewPasskey(RP_ID, RP_NAME, verifiedSession.email, masterPassword, userHandle);
  await savePasskeySecret(secret, verifiedSession.token);
}

/**
 * パスキーで認証してロックを解除する
 *
 * 他の端末でパスワードが変更されていた場合は、保存した内容が使えないため削除する。
 */
export async function unlockWithPasskey(): Promise<UnlockedVault> {
  const secret = await getPasskeySecret();
  if (!secret) throw new Error('passkey_not_registered');
  const password = await revealWithPasskey(RP_ID, secret).catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'OperationError') {
      throw new Error('passkey_secret_unreadable');
    }
    throw error;
  });
  try {
    return await unlock(password);
  } catch (error) {
    // 復号できない（他の端末でパスワードが変更された）場合のみ削除する。通信エラーなどはそのまま返す
    if (!(error instanceof DOMException && error.name === 'OperationError')) throw error;
    await deletePasskeySecret();
    throw new Error('passkey_outdated');
  }
}

export async function removePasskey(): Promise<void> {
  await deletePasskeySecret();
}

/** パスキーの認証用ウィンドウを開く */
export async function openPasskeyWindow(mode: PasskeyWindowMode): Promise<void> {
  const url = new URL(chrome.runtime.getURL('passkey.html'));
  url.searchParams.set('mode', mode);
  const sourceWindow = await chrome.windows.getCurrent();
  if (sourceWindow.id !== undefined && sourceWindow.id >= 0) {
    url.searchParams.set('sourceWindowId', String(sourceWindow.id));
  }
  await chrome.windows.create({ url: url.href, type: 'popup', focused: true, ...PASSKEY_WINDOW_SIZE });
}
