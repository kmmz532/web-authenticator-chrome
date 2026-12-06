/**
 * 拡張機能の設定値
 */

import { REGISTER_QUERY_PARAM } from '@web-authenticator/core/authNavigation';

/** APIのベースURL（ビルド時に環境変数 VITE_API_BASE_URL で指定する） */
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL;
export const API_ORIGIN = new URL(API_BASE_URL).origin;

const registrationUrl = new URL(API_BASE_URL);
registrationUrl.searchParams.set(REGISTER_QUERY_PARAM, '1');
export const REGISTRATION_URL = registrationUrl.href;

/** パスワードなしでロックを解除できる時間（分） */
export const KEY_CACHE_MINUTES = 5;

export const COPIED_DISPLAY_MS = 1500;

/** 非表示に設定したコードを、クリックで表示しておく時間（Web版と同じ） */
export const REVEAL_DISPLAY_MS = 10_000;

export const VAULT_WRITE_ATTEMPTS = 3;

export const QR_IMAGE_MAX_BYTES = 20 * 1024 * 1024;
export const QR_IMAGE_MAX_PIXELS = 36_000_000;

/** パスキーの認証用ウィンドウの大きさ */
export const PASSKEY_WINDOW_SIZE = { width: 380, height: 360 };

/** パスキーの処理が終わってから、認証用ウィンドウを閉じるまでの時間 */
export const PASSKEY_DONE_CLOSE_MS = 1500;
