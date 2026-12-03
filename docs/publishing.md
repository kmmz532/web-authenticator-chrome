# ビルドと公開

GitHub Actionsでビルドし、Chrome ウェブストアに公開する手順を示す。

## ワークフロー

| ワークフロー | 実行条件 | 内容 |
| --- | --- | --- |
| `Build`（`.github/workflows/build.yml`） | `main` へのプッシュ、プルリクエスト、手動実行 | ビルドし、ストアに提出できるZIPをArtifactとして保存する。`main` の場合は、GitHubのリリースの `nightly`（プレリリース）も最新のZIPに置き換える |
| `Release`（`.github/workflows/release.yml`） | `v*` 形式のタグのプッシュ | ビルドし、GitHubのリリースにZIPを添付し、Chrome ウェブストアに提出する |

本リポジトリ単体ではビルドできないため、どちらも本体リポジトリ `kmmz532/web-authenticator` を取得し、その `chrome/` に本リポジトリを配置してビルドする（共通処理は `.github/actions/build`）。

## リポジトリの設定

GitHubの本リポジトリの Settings > Secrets and variables > Actions で設定する。

### Secrets

| 名前 | 内容 | 必須 |
| --- | --- | --- |
| `CORE_REPO_DEPLOY_KEY` | 本体リポジトリ（非公開）を読み取るデプロイキーの秘密鍵。手順は後述する | `CORE_REPO_TOKEN` とどちらか一方 |
| `CORE_REPO_TOKEN` | 本体リポジトリを読み取るトークン。Fine-grained personal access tokenで、対象リポジトリを `kmmz532/web-authenticator` のみ、権限を Contents: Read-only とする。`CORE_REPO_DEPLOY_KEY` がある場合は使用しない | `CORE_REPO_DEPLOY_KEY` とどちらか一方 |
| `CWS_CLIENT_ID` | Chrome Web Store API用のOAuthクライアントID | ストアへの提出時 |
| `CWS_CLIENT_SECRET` | 同OAuthクライアントのシークレット | ストアへの提出時 |
| `CWS_REFRESH_TOKEN` | 同OAuthクライアントで取得したリフレッシュトークン | ストアへの提出時 |

### Variables

| 名前 | 内容 | 既定値 |
| --- | --- | --- |
| `API_BASE_URL` | 接続先のWeb AuthenticatorのURL | `https://totp.kmmz.jp` |
| `CORE_REF` | 取得する本体リポジトリのブランチ・タグ・コミット | `main` |
| `CWS_PUBLISHER_ID` | デベロッパーダッシュボードの発行者ID | なし |
| `CWS_EXTENSION_ID` | ストアのアイテムID。未設定の場合、`Release` はストアへの提出を行わない | なし |

### デプロイキーの登録

本体リポジトリのみを読み取り専用で取得できるデプロイキーを使用する。PATより権限の範囲が狭い。

```sh
ssh-keygen -t ed25519 -N "" -C "web-authenticator-chrome CI (read-only)" -f core_deploy_key
gh repo deploy-key add core_deploy_key.pub -R kmmz532/web-authenticator --title "web-authenticator-chrome CI (read-only)"
gh secret set CORE_REPO_DEPLOY_KEY -R kmmz532/web-authenticator-chrome < core_deploy_key
rm core_deploy_key core_deploy_key.pub
```

`gh repo deploy-key add` は、`--allow-write` を指定しない限り読み取り専用で登録される。

## 初回の公開

Chrome Web Store APIは新しいアイテムを作成できないため、初回はデベロッパーダッシュボードで手動で登録する。

1. [Chrome ウェブストア デベロッパーダッシュボード](https://chrome.google.com/webstore/devconsole) でデベロッパー登録を行う（登録料が必要）。
2. `Build` ワークフローを実行し、ArtifactのZIPを取得する（Artifactは、ZIPをさらにZIPで包んだ形式でダウンロードされるため、展開して中のZIPを使用する）。
3. ダッシュボードで「新しいアイテム」を選択し、ZIPをアップロードする。
4. 「ストアの掲載情報」「プライバシー」「配布」を入力する。入力内容は `docs/store-listing.md` を参照する。スクリーンショット（1280×800 または 640×400）が1枚以上必要となる。
5. 審査に提出する。
6. 発行されたアイテムIDを確認し、次を設定する。
   - 本リポジトリのVariables: `CWS_EXTENSION_ID`、`CWS_PUBLISHER_ID`
   - 本体のサーバー（Cloudflare）の環境変数: `EXTENSION_ORIGINS` に `chrome-extension://<アイテムID>` を追加する。開発用の拡張機能のIDも許可する場合は、カンマ区切りで並べる。

`EXTENSION_ORIGINS` にストアのIDを追加するまでは、ストアからインストールした拡張機能でログインできない。

## Chrome Web Store APIの認証情報

`Release` からストアに提出するために、OAuthクライアントとリフレッシュトークンを用意する。

1. Google Cloud Consoleでプロジェクトを作成し、「Chrome Web Store API」を有効にする。
2. OAuth同意画面を「外部」で作成し、ストアのアイテムを所有するGoogleアカウントをテストユーザーに追加する。
3. 「認証情報」で、種類を「ウェブ アプリケーション」としてOAuthクライアントIDを作成する。承認済みのリダイレクトURIに `https://developers.google.com/oauthplayground` を追加する。
4. [OAuth 2.0 Playground](https://developers.google.com/oauthplayground) の設定で「Use your own OAuth credentials」を選び、クライアントIDとシークレットを入力する。
5. スコープ `https://www.googleapis.com/auth/chromewebstore` を指定して認可し、「Exchange authorization code for tokens」でリフレッシュトークンを取得する。
6. クライアントID、シークレット、リフレッシュトークンを本リポジトリのSecretsに登録する。

OAuth同意画面が「テスト」状態の場合、リフレッシュトークンは7日で失効する。継続して使用する場合は、同意画面を「本番環境」に切り替える。

## 2回目以降の公開

1. `package.json` の `version` を上げる（ストアは同じバージョンのアップロードを受け付けない）。
2. コミットして `main` にプッシュする。
3. 同じバージョンのタグを作成してプッシュする。

```sh
git tag v0.2.0
git push origin v0.2.0
```

`Release` ワークフローが、タグと `package.json` のバージョンの一致を確認したうえで、GitHubのリリースを作成し、ストアに提出する。審査を通過すると公開される。
