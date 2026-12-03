# 24 Firebase 設計（Supabase案からの置換）

## 対応表
| Supabase案 | Firebase |
|---|---|
| PostgreSQL | Cloud Firestore（マルチテナント: `tenants/{tenantId}/…` サブコレクション） |
| Auth | Firebase Auth（メール/パスワード＋メールリンク=マジックリンク。管理者はMFA） |
| RLS | Firestore Security Rules ＋ カスタムクレーム(`tenantId, role, partnerId, customerId, branchIds`) |
| Storage | Cloud Storage for Firebase（非公開＋署名URL、Rulesでテナント分離） |
| pg_cron/jobs | Cloud Functions(スケジュール)＋`jobs`コレクション(outbox)。※Functionsは従量課金プラン(Blaze)が必要。導入前に公式料金確認 |
| トランザクション | Firestore transaction / batched write |

## RDB制約の代替（重要）
| 要件 | Firestoreでの実現 |
|---|---|
| 二重請求防止 | `invoiceAllocations/{sourceType_sourceId}` を決定的ID＋transactionで作成(存在すれば失敗) |
| 二重発注/二重支払 | 冪等キーを docId にして `create`（既存なら失敗） |
| スケジュール重複 | 担当者×日の `slotLocks/{assignee_date}` を transaction で読み、区間重複を検査して書込み |
| 採番 | `counters/{docType_year}` を transaction で increment |
| 確定後の不変 | Rulesで `status=='issued'` 以降の update を拒否、書込みは原則 Functions/サーバー経由 |
| 監査ログ | `auditLogs` は create のみ許可（update/delete 不可）、サーバー側で書込み |
| 価格・原価・委託費の秘匿 | **別コレクション分離**（Firestoreは列単位の秘匿不可）: `partnerFees`、`costs` は管理者のみ。受注先向けには適用価格のみを `customerPrices`/注文スナップショットに保持 |
| 集計(利益・売掛) | 集計ドキュメントを Functions で更新、または月次バッチ。CSV出力はサーバー側 |

## 制約・注意
- Firestoreは結合・横断検索が弱い → 検索用に必要フィールドを非正規化（車台番号・書類番号・法人名は検索用プレフィックス配列/正規化文字列）。全文検索が必要になれば外部検索サービスを後日検討
- 複合クエリはインデックス定義が必要（`firestore.indexes.json`）
- 金額は**整数(円)**で保持（浮動小数点禁止）、税率は基点(1000=10%)の整数
- 実プロジェクト作成・キー取得・デプロイはユーザー承認後。開発はFirebase Emulator Suiteで行う（外部課金なし）

## データ配置（概要）
`tenants/{t}` 配下: settings, customers/{c}/branches, contacts, products, serviceMenus, priceRules, orders/{o}/items, assignments, schedules, workReports, signatures, deliveries, inventoryMovements, inventoryBalances, invoices, payments, partnerPayables, documents, notifications, jobs, auditLogs, counters。`users/{uid}` にプロフィール(テナント・役割)。

## 予約・予定（2026-12-03 追加）
`tenants/{t}` 配下に追加: `shifts`(提携先のシフト・論理削除), `appointments`(商談など), `settings/booking`(予約の設定), `slotLocks/{date}`(同じ日の予約処理を直列化して二重予約を防ぐ), `shiftLocks/{partnerId}`。予約は requestKeys で二重送信を防止。検索は `date ==` / `partnerId ==` の単一条件のみ(複合インデックス不要)。
