# CLAUDE.md — PrestLink（旧称 CBM）/ 開発元 KWM LINK

自動車コーティング事業者向け統合業務管理Webアプリ。アプリ名は設定で変更可能にする（ハードコード禁止）。

## 現在のフェーズ
**Phase 0 承認済み(Q1-12回答済み)。デモ版を作成中。** 汎用化(マルチテナント・設定駆動)を前提とし、データ層はリポジトリ抽象化(デモ=インメモリ、後でFirestore)。デザイン: 黒ベース+シルバー/グレー/赤。進捗は `docs/23_progress.md`。

## 作業開始時の確認事項
1. `docs/23_progress.md` と `docs/21_open_questions.md`（未確定事項）を読む
2. 既存プロジェクト構成（package.json, supabase/）を確認し、合理的理由なく変更しない
3. 変更対象に関連する docs を読み、仕様変更時は同じ変更で docs も更新、`docs/22_change_log.md` に追記

## 開発原則
1. 一度入力した情報は二度入力させない
2. 受注先ごとの違いは設定で吸収（コード分岐しない）
3. 正常は自動、例外のみ管理者対応（例外管理型ダッシュボード）
4. 確定済み取引は価格改定・契約変更で変動させない（スナップショット保存）
5. スマホ最優先（PC縮小表示は禁止）。ボトムナビ、タップ44px以上、入力16px以上
6. 二重登録・二重請求・二重発注・二重支払いを決定的docID＋transactionで防止（冪等キー）
7. 外部連携が失敗しても受注・売上は失われない（outbox＋永続ジョブ＋再試行）
8. 不明な仕様は確定せず `21_open_questions.md` に記載して推奨案を提示

## 技術構成
Next.js(App Router)+TypeScript / Tailwind+shadcn/ui / Firebase(Firestore, Auth, Security Rules, Storage, Functions) ※D18。詳細は docs/24_firebase_design.md / Vercel / React Hook Form+Zod / React-pdf（日本語フォント埋込）/ Signature Pad / Resend / LINE Messaging API / Google Calendar・Drive API / Vitest+Playwright / PWA。
外部連携は `src/integrations/<name>/` に独立モジュール化し、インターフェース越しに利用する。

## 禁止事項
- 未確定仕様を確定扱い／要件の無断削除／モックのみで完成扱い／UIのみで完成扱い
- 権限をフロントだけで実装（必ずSecurity Rules＋サーバー側検証）
- 金額計算をフロントだけで確定（サーバー/DBで再計算。浮動小数点禁止、numeric/整数円）
- 確定済み請求書・納品書・受注金額の直接編集（訂正・取消・再発行で履歴保持）
- 本番での直接テスト、既存データの無断削除、秘密鍵のコード/GitHub登録
- 外部サービスへの実送信・実発注・課金契約の無断実行（テストは sandbox / dry-run）
- テスト未実施の機能を完成と報告
- 色だけで状態表現（文字・アイコン併用）

## 規約
- 全業務データはテナント配下。Security Rulesは tenant → 役割 → 法人/店舗/パートナー単位の順で絞る
- 履歴は物理削除せず論理削除。価格・委託費・請求・支払・在庫・権限は audit_logs 必須
- 時刻は timestamptz、表示は Asia/Tokyo。消費税端数処理は設定化
- Rules・インデックスはGit管理(`firestore.rules`)。開発はEmulator、本番と分離
- 検証画面幅: 360/375/390/430/768/1024/1440（Playwright）

## ドキュメント一覧
`docs/00`〜`docs/23`（README.md に索引）。詳細仕様は docs に分離し、ここには書かない。
