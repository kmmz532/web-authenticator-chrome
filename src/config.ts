/**
 * 拡張機能の設定値
 */

/** APIのベースURL（ビルド時に環境変数 VITE_API_BASE_URL で指定する） */
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL;

/** パスワードなしでロックを解除できる時間（分） */
export const KEY_CACHE_MINUTES = 5;
