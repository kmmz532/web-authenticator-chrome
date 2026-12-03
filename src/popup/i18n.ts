/** chrome.i18n のメッセージを取得する（public/_locales に定義する） */
export function t(key: string, substitutions?: string | string[]): string {
  return chrome.i18n.getMessage(key, substitutions) || key;
}
