# 海の回数券 自動点検

[実行結果を開く](https://github.com/tjworld-nft/umigakuweb/actions/workflows/umi-pass-check.yml) → 実行日時 → Summary の表で点検結果を確認します。手動点検は Run workflow で main を選びます。

- 日本時間の毎朝5時37分に本番の匿名閲覧と隔離テストを実行します。GitHubの混雑などで開始が遅れる場合があります。
- 関連する変更のプルリクエストでは、隔離テストだけを実行します。
- main の公開処理が成功したら、本番画面と配信ファイルを照合します。
- 異常や検査途中のエラーは失敗として表示します。GitHubの通知設定で Actions の失敗通知を受け取れます。自動修正、販売停止、購入、通知の再送は行いません。

## 赤い印が付いた場合

1. 本番の匿名閲覧が失敗したら、最新の公開処理の結果と失敗した行を確認し、手動点検で再現を確認します。同時デプロイ中は版がずれることがあります。503や内容の不一致が続く場合は、公開担当者が該当ページと公開版を照合します。
2. 未ログイン時の情報や本人確認、利用回数、決済先で異常が出た場合は、通常利用への影響を優先して店舗責任者が確認します。二重発券や再購入で調整しないでください。公開リポジトリのログ・コメントに顧客情報や認証情報を載せないでください。
3. 画面の問題は対象ブラウザと幅を確認します。アクセシビリティの項目には axe-core のルール名が出ます。表示やリンクが変わった場合は、正しい仕様を確認して該当のテストを更新します。
4. 依存関係の準備が失敗した場合や定期実行が見当たらない場合は、点検未完了です。Actions の設定・実行履歴を確認し、再実行してください。

## 範囲

本番は固定した同一サイトのURLへの匿名GETのみです。フォーム、決済先、外部サービスには送信しません。通常表示用の未ログインAPIでセッションが作られますが、そのCookieを保存・再利用しません。公開ファイルを main と照合し、画面とAPIの保護設定を点検します。

操作テストは毎回新しく作る架空の台帳とテスト用のメール受け皿を使います。PHPの実メール送信と外部HTTP関数を制限し、ブラウザのリクエスト先はローカルに限定します。実際のカード決済、メール・LINE到着、実台帳のバックアップや定期処理、端末固有の表示、操作の分かりやすさのすべては保証できません。配色や説明を大きく変えたときは実機でも確認してください。

## 開発時の再現

Node.js 24、PHP 8.3以上（mbstring、pdo_sqlite、sodium、pcntl）、日本語フォントを用意します。リポジトリのルートから実行します。

```sh
cd .agents/umi-wallet/monitor
npm ci --ignore-scripts --no-audit --no-fund
./node_modules/.bin/playwright install chromium webkit
npm test
```

本番と同じ版のファイルを使って、本番の匿名閲覧のみを再現する場合はこのディレクトリで `node public.cjs` を実行します。APIレスポンス、確認コード、Cookie、画面画像、テスト台帳は成果物に保存しません。点検コードはFTP配信の対象外です。

設計時の参照先は [OWASPのHTTPヘッダー解説](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html)、[W3Cのリフロー解説](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html)、[GitHubの実行イベント](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) です。
