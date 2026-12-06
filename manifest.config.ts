/**
 * manifest.json の生成
 *
 * API のドメインを host_permissions に入れるため、ビルド時の環境変数から生成する。
 */

import { BROWSER_LINK_TAB_CALLBACK, isLoopbackBrowserLink } from '../packages/core/src/browserLink';

/**
 * 拡張機能の公開鍵（manifest の key）
 *
 * 展開したフォルダの場所によらず、拡張機能のIDを cnfmajiojmgimomffijeoehpkgifmepk に固定する。
 * ストアを使用せず、パッケージ化されていない拡張機能として配布するために使用する。
 * サーバーの EXTENSION_ORIGINS には chrome-extension://cnfmajiojmgimomffijeoehpkgifmepk を登録する。
 */
const EXTENSION_PUBLIC_KEY =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAk1nz2sgZe1i8gxcEIPC/ZR3HL/lEtCdS7ScsauCn3rapeE6yhbo8XkPVQjFRzias0IZHT1Bd0JMORf3ZrvICgItMZTMDWgh6An/qJ2S/cMk9Cb7CrOPg8ig6cQ8yg9yF70clw6531NingIBtFiaLR0B1T3CVAmuxAI7NguDHbGhgIW/gkPfhJSt/qYlzsLwbOKheHnQFdxVabfm/D5zMQloDTOABcSRoNA5UTy36+gnRNGSHGHtHGGdptok+waS1Tu92E929F9rh35cCfhWZJPVH7YYn05u45Z2utSPQO+91BeaCahWY8ITSJ6p16SmIJokVBM0Pfhn/tV3jwRdkgQIDAQAB';

const ICONS = {
  16: 'icons/icon-16.png',
  32: 'icons/icon-32.png',
  48: 'icons/icon-48.png',
  128: 'icons/icon-128.png',
};

export function createManifest(apiBaseUrl: string, version: string) {
  const apiUrl = new URL(apiBaseUrl);
  const apiOrigin = apiUrl.origin;
  return {
    manifest_version: 3,
    key: EXTENSION_PUBLIC_KEY,
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'ja',
    version,
    icons: ICONS,
    action: {
      default_popup: 'popup/index.html',
      default_icon: ICONS,
    },
    minimum_chrome_version: '116',
    permissions: ['storage', 'activeTab', 'identity'],
    background: { service_worker: 'browser-link-worker.js', type: 'module' },
    host_permissions: [`${apiOrigin}/*`],
    ...(isLoopbackBrowserLink(apiUrl) && {
      web_accessible_resources: [{ resources: [BROWSER_LINK_TAB_CALLBACK], matches: [`http://${apiUrl.hostname}/*`] }],
    }),
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'none'",
    },
  };
}
