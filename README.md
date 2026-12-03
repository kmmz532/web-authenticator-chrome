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

ビルドの前に `.env.example` を `.env` にコピーし、`VITE_API_BASE_URL` に接続先のWeb AuthenticatorのURLを指定する。`manifest.json` はこの値から生成され、`host_permissions` には接続先のオリジンのみが入る。

`dist/` が生成される。Chromeの `chrome://extensions` でデベロッパーモードを有効にし、「パッケージ化されていない拡張機能を読み込む」で `dist/` を指定する。

## サーバー側の設定

サーバーは、環境変数 `EXTENSION_ORIGINS` に登録された拡張機能のオリジンからの通信のみを受け付ける。拡張機能を読み込んだ後、`chrome://extensions` に表示されるIDを使用して、次のように設定する（複数ある場合はカンマ区切り）。

```
EXTENSION_ORIGINS=chrome-extension://<拡張機能ID>
```

ローカル開発では本体リポジトリの `.dev.vars` に追加する。パッケージ化されていない拡張機能のIDは読み込んだフォルダのパスから決まるため、フォルダを移動するとIDが変わる。

## 機能

- メールアドレスとマスターパスワードでログインし、Vaultを取得して復号する
- TOTPコードの表示（クリックでコピー）と検索
- ロックとロック解除（解除後5分間はパスワードなしで開ける。ブラウザを閉じると無効になる）
- 同期（ポップアップを開いたときと「同期」ボタンでサーバーから取得する）

拡張機能からはVaultの読み取りのみを行い、追加・編集・削除はWeb版で行う。共有Vaultとパスキーによるロック解除には対応していない。

## 公開

GitHub Actionsによるビルドと、Chrome ウェブストアへの公開手順は [docs/publishing.md](docs/publishing.md) を参照する。ストアの掲載情報の文案は [docs/store-listing.md](docs/store-listing.md) にまとめている。
