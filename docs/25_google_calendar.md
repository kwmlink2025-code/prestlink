# 25 Googleカレンダー連携（設計・未接続）

## 目的
PrestLinkの予定（施工・商談など）を、管理者・提携先それぞれのGoogleカレンダーに表示する。正本はPrestLink（二重管理しない）。

## 段階的な進め方（推奨）
| 段階 | 方式 | 長所 | 制約 |
|---|---|---|---|
| 1 | **一方向・購読URL(iCal)**: 利用者ごとの秘密URLをGoogleカレンダーの「URLで追加」に登録 | OAuth・Google審査が不要、無料、実装が小さい | Google側の更新反映に数時間〜1日かかる。Google→PrestLinkの反映なし。URLが漏れると予定が見える（再発行で無効化） |
| 2 | **一方向・API書き込み(OAuth)**: PrestLink→Google にほぼリアルタイムで反映 | 即時反映 | Google Cloud でOAuth同意画面の設定が必要。外部ユーザーが多い本番では「calendar.events」権限の審査が必要。トークンの安全な保管が必要 |
| 3 | 双方向（Googleで入れた予定をPrestLinkの「予約不可」に反映） | 二重入力が減る | 変更通知(Webhook)の受信・競合処理が必要。複雑になるため、要望が確定してから |

## 実装済み（試験モード）
- `src/integrations/google-calendar/`
  - `mapping.ts`: 施工・予定 → Googleの予定形式（日本時間、終日は翌日終了、**金額は書き込まない**、PrestLinkのIDで重複防止）
  - `index.ts`: `dryRunSync()` … 送信せず記録のみ。`GOOGLE_CALENDAR_MODE=live` は未実装（エラー）
- テスト: `tests/gcal.test.ts`

## 実接続の前に必要なこと（承認事項）
1. 段階1か段階2かの決定
2. 段階2の場合: Google Cloud プロジェクトでOAuth同意画面・クライアントIDを作成（ユーザー作業）
3. 送信はoutbox(jobs)経由・失敗時は再試行（CLAUDE.md 原則7）
