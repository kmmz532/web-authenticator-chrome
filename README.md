# web-authenticator-chrome

Web AuthenticatorのChrome拡張機能（Manifest V3）。

本リポジトリは [web-authenticator](https://github.com/kmmz532/web-authenticator) の `chrome/` にサブモジュールとして組み込んで使用する。暗号化・同期などの共通処理は本体リポジトリの `packages/core` を参照するため、本リポジトリ単体ではビルドできない。

設計は本体リポジトリの `docs/chrome-extension-design.md` を参照する。

## 取得

```sh
git clone --recurse-submodules git@github.com:kmmz532/web-authenticator.git
cd web-authenticator/chrome
```

## ビルド

```sh
# 本体リポジトリの依存関係（packages/core が使用する hash-wasm など）
cd ..
npm install
cd chrome

npm install
npm run build
```

`@web-authenticator/core/*` は、`tsconfig.json` の `paths` と `vite.config.ts` の `alias` で `../packages/core/src/*` を参照する。

`dist/` が生成される。Chromeの `chrome://extensions` でデベロッパーモードを有効にし、「パッケージ化されていない拡張機能を読み込む」で `dist/` を指定する。
