/**
 * manifest.json の生成
 *
 * API のドメインを host_permissions に入れるため、ビルド時の環境変数から生成する。
 */

const ICONS = {
  16: 'icons/icon-16.png',
  32: 'icons/icon-32.png',
  48: 'icons/icon-48.png',
  128: 'icons/icon-128.png',
};

export function createManifest(apiBaseUrl: string, version: string) {
  const apiOrigin = new URL(apiBaseUrl).origin;
  return {
    manifest_version: 3,
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'ja',
    version,
    icons: ICONS,
    action: {
      default_popup: 'popup/index.html',
      default_icon: ICONS,
    },
    permissions: ['storage'],
    host_permissions: [`${apiOrigin}/*`],
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'none'",
    },
  };
}
