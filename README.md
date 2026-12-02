# PrestLink（旧称 CBM）

開発元: KWM LINK / 自動車コーティング事業向け統合業務管理システム（仮称）

状態: **Phase 0 承認済み。`app/` にデモ版(Next.js)を実装中。DBはFirebase予定(docs/24)。**
起動: `cd app && npm install && npm run dev`

## ドキュメント索引
| 文書 | 内容 | 状態 |
|---|---|---|
| [00 概要](docs/00_project_overview.md) | 目的・体制・推奨構成と採用理由 | ✅ |
| [01 要件](docs/01_requirements.md) | 機能分解、確定/提案/未確定、矛盾・不足 | ✅ |
| [02 業務フロー](docs/02_business_flow.md) | Mermaid業務フロー・状態遷移 | ✅ |
| [04 画面一覧/05 遷移](docs/04_screen_list.md) | 画面一覧・遷移 | ✅ |
| [06 UI/UX](docs/06_ui_ux_guidelines.md) | スマホ/PCワイヤーフレーム・操作フロー | ✅ |
| [08 DB設計/09 ER](docs/08_database_design.md) | テーブル・制約・Mermaid ER | ✅ |
| [10 権限](docs/10_permission_design.md) | 権限マトリクス・RLS方針 | ✅ |
| [13 自動化/14 連携](docs/13_automation_design.md) | 自動化ルール・外部連携と制約 | ✅ |
| [16 開発計画](docs/16_development_plan.md) | フェーズ依存関係・運用コスト | ✅ |
| [20 決定ログ](docs/20_decision_log.md) / [21 未確定事項](docs/21_open_questions.md) | | ✅ |
| [23 進捗](docs/23_progress.md) | 作成済み/未作成の一覧 | ✅ |
| 03,07,11,12,15,17,18,19,22 | 後続で詳細化（骨子は上記文書に内包） | ⏳ |
| [24 Firebase設計](docs/24_firebase_design.md) | Supabase案からの置換 | ✅ |
