# ストアの掲載情報

Chrome ウェブストアのデベロッパーダッシュボードに入力する内容の文案を示す。

## ストアの掲載情報

### 名前

Web Authenticator（`manifest.json` の `name` から自動で設定される）

### 概要（132文字以内）

日本語:

> Web Authenticatorに登録したワンタイムパスワード（TOTP）を表示・コピーする。データは端末上で暗号化・復号する。

英語:

> View and copy one-time passwords (TOTP) stored in Web Authenticator. Your data is encrypted and decrypted on your device.

### 説明

日本語:

> Web Authenticatorに登録した二要素認証のワンタイムパスワードを、ブラウザのツールバーから表示・コピーするための拡張機能です。
>
> ・Web Authenticatorのアカウントでログインし、登録済みのアカウントのコードを一覧表示します。
> ・コードをクリックするとクリップボードにコピーします。
> ・サービス名やアカウント名で検索できます。
> ・ロックを解除してから5分間は、マスターパスワードなしで開けます。ブラウザを閉じると再度パスワードが必要になります。
>
> シークレットは端末上で暗号化された状態で保存・同期され、復号はマスターパスワードを使用して端末上でのみ行います。サーバーが平文のシークレットを受け取ることはありません。
>
> アカウントの追加・編集・削除は、Web版（https://totp.kmmz.jp）で行います。

英語:

> A browser extension that shows the two-factor authentication codes stored in Web Authenticator from the toolbar.
>
> - Log in with your Web Authenticator account and see the codes for all registered accounts.
> - Click a code to copy it to the clipboard.
> - Search by service or account name.
> - After unlocking, the extension stays unlocked for 5 minutes. Closing the browser locks it again.
>
> Your secrets are stored and synced in encrypted form and are decrypted only on your device with your master password. The server never receives your secrets in plain text.
>
> Add, edit and delete accounts in the web app (https://totp.kmmz.jp).

### カテゴリ

仕事効率化（Productivity）

### 画像

| 種類 | サイズ | 備考 |
| --- | --- | --- |
| アイコン | 128×128 | `public/icons/icon-128.png` |
| スクリーンショット | 1280×800 または 640×400 | 1枚以上。架空のアカウントのみを表示した状態で撮影する |
| プロモーション タイル（小） | 440×280 | 任意 |

## プライバシー

### 単一用途の説明

> Web Authenticatorに保存したワンタイムパスワードを表示し、コピーする。

### 権限の使用理由

| 権限 | 使用理由 |
| --- | --- |
| `storage` | ログイン状態（メールアドレスとアクセストークン）、暗号化されたVault、ロック解除状態の有効期限を保存するため。 |
| `identity` | Web Authenticatorとのブラウザー連携ログインを開始し、認証後の結果を拡張機能に受け取るため。Googleアカウント情報は取得しない。 |
| ホスト権限（`https://totp.kmmz.jp/*`） | Web Authenticatorのサーバーにログインし、アクセストークンやVault（暗号化済み）を取得・同期するため。接続先はこのドメインのみ。 |

### リモートコード

「いいえ、リモートコードを使用していません」を選択する。すべてのスクリプトは拡張機能に同梱している。WebAssembly（鍵導出用のArgon2id）も同梱のものを使用する。

### データの使用

収集するデータとして次を選択する。

| 種類 | 内容 |
| --- | --- |
| 個人を特定できる情報 | メールアドレス（ログインに使用する） |
| 認証情報 | マスターパスワードから導出した認証用ハッシュ（ログインに使用する。マスターパスワード自体は送信しない） |

次の3項目すべてに同意する。

- 承認済みのユースケース以外で、ユーザーデータを第三者に販売、譲渡しない。
- 拡張機能の単一用途と関係のない目的で、ユーザーデータを使用、譲渡しない。
- 信用力の判定や融資の目的で、ユーザーデータを使用、譲渡しない。

### プライバシーポリシーのURL

`https://totp.kmmz.jp/privacy`

## 配布

- 公開設定: 公開（またはテスト中は「限定公開」）
- 地域: すべての地域
