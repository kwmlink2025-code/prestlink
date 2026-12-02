# 08 データベース設計 / 09 ER図

## 共通規約
- PK: `uuid`。全業務表に `tenant_id uuid not null`、`created_at/updated_at timestamptz`、`created_by`
- 金額: `numeric(14,0)`（円）、率: `numeric(7,4)`、数量: `numeric(14,3)`。float禁止
- 論理削除 `deleted_at`。履歴・書類は物理削除不可（トリガーで拒否）
- 状態は `text + CHECK`（または enum）。確定後テーブルは UPDATE禁止トリガー（invoices.status='issued' 以降の金額列、snapshot系）
- 採番は `document_sequences(tenant_id, doc_type, fiscal_year)` を `SELECT … FOR UPDATE` で原子的に

## 重複防止の主な制約
| 対象 | 制約 |
|---|---|
| 二重請求 | `invoice_source_allocations` に `UNIQUE(source_type, source_id)`（1明細は1請求にのみ）。取消時は `released_at` で解放 |
| 二重発注 | `purchase_orders.idempotency_key UNIQUE(tenant_id, key)`、発注候補は `supplier_id+trigger_date` で一意 |
| 二重支払 | `partner_payment_statement_items UNIQUE(payable_id)` |
| スケジュール重複 | `schedules` に `EXCLUDE USING gist (tenant_id WITH =, assignee_id WITH =, tstzrange(start_at,end_at) WITH &&) WHERE status='confirmed'`（btree_gist） |
| 通知/ジョブ | `automation_jobs UNIQUE(rule_id, dedupe_key)` |
| 二重タップ | 作成APIは `Idempotency-Key` を `request_keys` に保存 |

## 価格解決
`price_rules(scope: tenant|group|customer|branch|order, target_type: product|service, method: ratio_of_list|discount_rate|discount_amount|fixed|cost_ratio|qty_tier|vehicle_size|period, value, valid_from, valid_to, priority, status)`。解決は DB関数 `resolve_price(customer_id, branch_id, item, qty, vehicle_size, at)` が単一の正。結果＋適用ルールID＋定価/原価/税区分を `order_price_snapshots` に複写。

## 受注
`orders`(共通: customer/branch/経路/状態類/合計) ─ `order_items`(item_type: service|product、数量、delivered_qty、returned_qty、単価snapshot) / `service_orders`(vehicle_id、希望日、期限、場所) / `product_orders`(納品希望、配送方法)。`vehicles`(vin, plate は tenant内で検索可、UNIQUE(tenant_id, vin) where vin not null)。

## 在庫
`inventory_movements(type: purchase_in|sale_out|work_use|transfer|consign|return|dispose|damage|stocktake_adj, location_from/to, qty, lot_id, ref_type, ref_id, reason)` が正本。`inventory_balances` はトリガー更新、差異監視ジョブで再計算照合。引当は `inventory_reservations`、販売可能 = 現在庫 − 引当。

## 経理
`sales_records`(計上基準日、売上種別、金額、税区分、order_item_id UNIQUE) / `direct_costs` / `invoices`(status draft→issued→void、番号UNIQUE) / `invoice_items`(納品書単位の複写) / `payments_received` + `payment_allocations`(消込、合計≤入金額をCHECK/トリガー) / `partner_payables`(assignment毎) / statements / `partner_payments`。

## ER図（主要）
```mermaid
erDiagram
  tenants ||--o{ users : has
  tenants ||--o{ customers : has
  customers ||--o{ customer_branches : has
  customer_branches ||--o{ customer_contacts : has
  customers ||--o{ orders : places
  orders ||--o{ order_items : contains
  orders ||--o| service_orders : is
  orders ||--o| product_orders : is
  service_orders }o--|| vehicles : for
  order_items ||--|| order_price_snapshots : fixes
  products ||--o{ order_items : sold_as
  service_menus ||--o{ order_items : sold_as
  products ||--o{ price_rules : priced_by
  service_orders ||--o{ work_assignments : assigned
  partners ||--o{ work_assignments : accepts
  work_assignments ||--|| assignment_fee_snapshots : fixes
  work_assignments ||--o{ schedules : books
  work_assignments ||--o| work_reports : reports
  work_reports ||--o{ work_report_photos : has
  work_reports ||--o{ material_usages : uses
  work_reports ||--o{ signatures : signed_by
  order_items ||--o{ deliveries : delivered_in
  deliveries ||--o{ delivery_items : has
  order_items ||--o{ sales_records : books
  invoices ||--o{ invoice_items : has
  invoice_items ||--o{ invoice_source_allocations : consumes
  invoices ||--o{ payment_allocations : settled_by
  payments_received ||--o{ payment_allocations : allocates
  work_assignments ||--o{ partner_payables : yields
  partner_payables }o--|| partner_payment_statement_items : listed
  products ||--o{ inventory_movements : moves
  inventory_locations ||--o{ inventory_movements : at
  suppliers ||--o{ purchase_orders : receives
  purchase_orders ||--o{ purchase_order_items : has
  documents ||--o{ document_versions : versions
  documents ||--o{ document_send_histories : sent
```
テーブル候補は指示書32章に準拠。追加: `request_keys`, `jobs`(outbox), `order_change_requests`, `feature_flags`。
