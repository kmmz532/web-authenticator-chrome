# Web Authenticator Chrome拡張機能

[Web Authenticator](https://totp.kmmz.jp)のChrome拡張機能（Manifest V3）

- https://chromewebstore.google.com/detail/web-authenticator/ijbbgmmnmkfgdmcnejopjjpmccgokgpk

<img width="239" height="395" alt="image" src="https://github.com/user-attachments/assets/2fe8b3a9-7934-448b-9398-2e065b10ef81" />

本リポジトリは [web-authenticator](https://github.com/kmmz532/web-authenticator) の `chrome/` にサブモジュールとして組み込んで使用する。暗号化・同期などの共通処理は本体リポジトリの `packages/core` を参照するため、本リポジトリ単体ではビルドできない。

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

## Chromeでローカル開発する

1. ローカルのWeb版に接続する場合は、本体リポジトリの `.dev.vars` に下記の `EXTENSION_ORIGINS` を設定し、本体側で `npm run dev` を起動する。
2. 別のターミナルで `chrome/` に移動し、`npm run dev` を起動する。
3. Chromeの `chrome://extensions` でデベロッパーモードを有効にし、「パッケージ化されていない拡張機能を読み込む」で `chrome/dist-dev/` を指定する。ツールバーから拡張機能を開く。
4. ソースを変更すると `dist-dev/` が再ビルドされる。ビルドが終わったら `chrome://extensions` で拡張機能を再読み込みし、ポップアップを開き直す。

開発時の接続先は既定で `http://localhost:3000`。別のWeb版につなぐ場合は `chrome/.env.development.local` に `VITE_API_BASE_URL` を設定し、開発コマンドを再起動する。配布用の `npm run build` は `dist/` に出力する。

### ストア掲載用の画面プレビュー

`npm run dev` で `dist-dev/` が生成された後、Chromeに読み込んだ開発版で次のURLを開く。ログインやWeb版サーバーは不要で、画面には撮影用のサンプルOTPが表示される。

- 日本語: `chrome-extension://ijbbgmmnmkfgdmcnejopjjpmccgokgpk/demo.html?lang=ja`
- English: `chrome-extension://ijbbgmmnmkfgdmcnejopjjpmccgokgpk/demo.html?lang=en`

このデモページは `npm run dev` の開発ビルドにのみ含まれ、配布用ビルドには含まれない。

### 本番APIに接続して試す

`chrome/` で `npm run dev:production` を実行し、Chromeの「パッケージ化されていない拡張機能を読み込む」で `chrome/dist-dev-production/` を指定する。接続先は `https://totp.kmmz.jp` で、Vaultへの追加・変更は本番アカウントに反映される。ローカルのWebサーバーは起動不要。

ログイン状態と同期キャッシュは接続先ごとに保存される。この変更を取り込んだ後の初回利用時は、接続先のアカウントでログインする。

開発用と配布用は同じ拡張機能IDを使う。両方を同時に試す場合はChromeのプロファイルを分ける。

## サーバー側の設定
サーバーは、環境変数 `EXTENSION_ORIGINS` に登録された拡張機能のオリジンからの通信のみを受け付ける。

`manifest.json` の `key` により、拡張機能のIDは展開したフォルダの場所によらず `ijbbgmmnmkfgdmcnejopjjpmccgokgpk` に固定される。サーバーには次のように登録する。

```
EXTENSION_ORIGINS=chrome-extension://ijbbgmmnmkfgdmcnejopjjpmccgokgpk
```

ローカル開発では本体リポジトリの `.dev.vars` に、本番ではCloudflareの環境変数（`npx wrangler secret put EXTENSION_ORIGINS`）に登録する。

## ストアを使用しないインストール
1. GitHubのリリースから `web-authenticator-chrome-<バージョン>.zip` をダウンロードし、展開する。
2. Chromeで `chrome://extensions` を開き、デベロッパーモードを有効にする。
3. 「パッケージ化されていない拡張機能を読み込む」で、展開したフォルダを指定する。

更新する場合は、新しいバージョンのZIPを同じフォルダに上書きして展開し、`chrome://extensions` で再読み込みする。

## 機能
- Chrome 122以降で利用できる
- Web版で連携してからマスターパスワードでVaultを解除する。メールアドレスとマスターパスワードで直接ログインすることもできる
- 表示中のタブや画像ファイルからOTP設定用QRコードを読み取り、確認してから個人Vaultに登録する。ポップアップに画像を貼り付けても読み取れる
- 個人/共有 Vault の TOTP/HOTPコードを表示し、クリックでコピーする
- サービス名、アカウント名、カテゴリ名、タグで検索する。`#タグ名` でタグだけを検索する
- カテゴリのタブで絞り込む。お気に入りは一覧の先頭にまとめて表示する
- 非表示に設定したアカウントのコードは伏せて表示し、クリックすると10秒間表示する（Web版と同じ）
- ポップアップ下部で Web版と同じ 4 種類のテーマを選べる。設定は拡張機能に保存される
- ロックとロック解除（解除後5分間はパスワードなしで開ける。ブラウザを閉じると無効になる）
- PRF対応のパスキーでロック解除する。Web版とは別に、拡張機能内で登録する（ログアウト後は再登録が必要）
- 同期（ポップアップを開いたときと「同期」ボタンでサーバーから取得する）

個人VaultのHOTPは、拡張機能の「次のコード」でカウンターを進められる。既存アカウントの編集や削除は、ポップアップの「Web版を開く」から行う。

### パスキーの動作確認

1. Web版でパスキーを登録し、ロック解除できることを確認する。
2. 拡張機能にログインし、指紋アイコンからパスキーを登録する。
3. 拡張機能を手動でロックし、パスキーで解除する。元のウィンドウでポップアップが開くか、成功画面から手動で開くとOTP一覧が表示されることを確認する。
4. Web版の既存パスキーでも引き続きロック解除できることを確認する。
5. 認証をキャンセルした場合は登録が消えず、再試行できることを確認する。
6. 以前登録したパスキーが見つからない場合は、マスターパスワードで解除し、指紋アイコンから登録を解除して再登録する。

## 公開
GitHub Actionsによるビルドと、Chrome ウェブストアへの公開手順は [docs/publishing.md](docs/publishing.md) を参照する。ストアの掲載情報の文案は [docs/store-listing.md](docs/store-listing.md) にまとめている。
