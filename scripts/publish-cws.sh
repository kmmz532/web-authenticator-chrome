#!/usr/bin/env bash
# Chrome ウェブストアにZIPをアップロードし、審査に提出する（Chrome Web Store API V2）
#
# 必要な環境変数:
#   CWS_CLIENT_ID, CWS_CLIENT_SECRET, CWS_REFRESH_TOKEN  OAuth クライアントとリフレッシュトークン
#   CWS_PUBLISHER_ID                                     デベロッパーダッシュボードの発行者ID
#   CWS_EXTENSION_ID                                     拡張機能のアイテムID
#
# 使い方: publish-cws.sh <zip>

set -euo pipefail

zip_path="${1:?ZIPファイルのパスを指定してください}"
for name in CWS_CLIENT_ID CWS_CLIENT_SECRET CWS_REFRESH_TOKEN CWS_PUBLISHER_ID CWS_EXTENSION_ID; do
  if [ -z "${!name:-}" ]; then
    echo "::error::$name が設定されていません" >&2
    exit 1
  fi
done

api="https://chromewebstore.googleapis.com"
item="publishers/${CWS_PUBLISHER_ID}/items/${CWS_EXTENSION_ID}"

access_token="$(
  curl -fsS -X POST https://oauth2.googleapis.com/token \
    --data-urlencode "client_id=${CWS_CLIENT_ID}" \
    --data-urlencode "client_secret=${CWS_CLIENT_SECRET}" \
    --data-urlencode "refresh_token=${CWS_REFRESH_TOKEN}" \
    --data-urlencode "grant_type=refresh_token" |
    jq -r '.access_token'
)"
if [ -z "$access_token" ] || [ "$access_token" = "null" ]; then
  echo "::error::アクセストークンを取得できませんでした" >&2
  exit 1
fi
echo "::add-mask::${access_token}"

echo "Uploading ${zip_path}"
upload_response="$(curl -fsS -X POST -H "Authorization: Bearer ${access_token}" -T "$zip_path" "${api}/upload/v2/${item}:upload")"
echo "$upload_response"

# アップロードの処理が完了するまで待つ
for _ in $(seq 1 30); do
  if echo "$upload_response" | grep -q 'FAILED'; then
    echo "::error::アップロードに失敗しました" >&2
    exit 1
  fi
  if ! echo "$upload_response" | grep -q 'IN_PROGRESS'; then
    break
  fi
  sleep 10
  upload_response="$(curl -fsS -H "Authorization: Bearer ${access_token}" "${api}/v2/${item}:fetchStatus")"
  echo "$upload_response"
done
if echo "$upload_response" | grep -q 'IN_PROGRESS'; then
  echo "::error::アップロードの処理が完了しませんでした" >&2
  exit 1
fi

echo "Submitting for review"
curl -fsS -X POST -H "Authorization: Bearer ${access_token}" "${api}/v2/${item}:publish"
echo
