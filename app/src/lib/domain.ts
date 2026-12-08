// 金額はすべて整数(円)。税率は百分率の整数(10 = 10%)。浮動小数点で金額を保持しない。
export type PriceMethod = "ratio_of_list" | "discount_rate" | "discount_amount" | "fixed" | "cost_ratio";
export type PriceScope = "order" | "branch" | "customer" | "group" | "standard";

export interface PriceRule {
  id: string;
  scope: PriceScope;
  targetId: string; // 商品/施工メニューID
  scopeId?: string; // 店舗/法人/グループID
  method: PriceMethod;
  value: number; // ratio/discount_rate: %、amount/fixed: 円
  validFrom?: string; // YYYY-MM-DD
  validTo?: string;
}

export interface Item {
  id: string;
  kind: "product" | "service";
  code: string;
  name: string;
  listPrice: number;
  standardPrice: number;
  cost: number;
  taxRate: number;
  unit: string;
  minStock?: number; // 在庫は台帳から算出(stockフィールドは持たない)
  supplierId?: string; targetStock?: number; orderUnit?: number;
  stdMaterials?: { itemId: string; qty: number }[]; // 施工メニューごとの標準使用量
  workMinutes?: number; // 施工メニューの作業時間(分)。予約枠の計算に使う
  partnerFee?: number; // 施工メニューの標準委託費(税抜)。予約時の委託費スナップショットに使う
}

export type WorkStatus =
  | "new" | "reviewing" | "scheduling" | "requested" | "pending_approval"
  | "confirmed" | "in_progress" | "done" | "awaiting_receipt" | "delivered" | "cancelled";

/** 注文明細。単価・定価・適用ルール・税率は受注時のスナップショット(マスター変更の影響を受けない) */
export interface OrderLine {
  itemId: string;
  qty: number;
  deliveredQty: number;
  unitPrice: number;
  listPrice: number;
  appliedRule: string;
  taxRate: number;
}
export type MovementType = "purchase_in" | "sale_out" | "work_use" | "transfer" | "return" | "dispose" | "damage" | "stocktake_adj";
/** 在庫台帳(正本)。qtyは増減の符号付き。残高は集計で求める。 */
export interface Movement {
  id: string; itemId: string; type: MovementType; qty: number;
  refType?: "order" | "purchase"; refId?: string; reason: string; at: string;
}
export interface StockRow { item: Item; onHand: number; reserved: number; available: number; }

export interface Order {
  id: string;
  no: string;
  kind: "service" | "product";
  customerId: string;
  branchName: string;
  channel: Channel;
  status: WorkStatus;
  vehicle?: string;
  plate?: string;
  lines: OrderLine[];
  deliveryMethod?: "own" | "courier";
  seq?: number; // 並び順(Firestore用)
  deliveredAt?: string;
  date?: string; // 施工/納品日 YYYY-MM-DD
  startTime?: string;
  endTime?: string;
  place?: string;
  partnerId?: string;
  assignment?: "none" | "pending" | "approved" | "declined";
  feeSnapshot?: number; // 委託費スナップショット
  declinedBy?: string[]; // 辞退した提携先(自動の再依頼で除外)
  bookedAt?: string; // 取引先が予約枠から申し込んだ日時
  invoiced: boolean;
  paid: boolean;
  note?: string;
  // ---- 依頼の記録(第2版 P1)。移行前の受注には無い ----
  request?: RequestInfo; // 依頼担当者名・車台番号・追加オプション等
  enteredBy?: EnteredBy; // 実際に入力した人
  receivedAt?: string; // 依頼の確定(受付)日時
  confirmation?: Confirmation; // 取引先の確認状態
  // ---- 変更管理(第2版 P2) ----
  revision?: number; // 変更が反映されるたびに+1(楽観ロック)。未設定=0
  changeSeq?: number; // 変更申請の通し番号
  changePending?: boolean; // 承認待ちの変更申請がある間は納品完了・納品書発行を止める
}

/** 入力経路。画面表示は CHANNEL_LABEL(lib/request.ts) */
export type Channel = "app" | "admin" | "phone" | "line" | "mail" | "fax" | "other";
export type Actor = "admin" | "partner" | "customer";
/** 取引先が入力する依頼の項目(施工メニュー・店舗・車種・登録番号・日時・備考は Order 側) */
export interface RequestInfo {
  requesterName: string; vin?: string; placeNote?: string; desiredDeadline?: string; optionItemIds: string[];
  contactedAt?: string; // 代理入力: 依頼を受けた日時(電話・LINE等)
  sourceNote?: string; // 代理入力: LINE・メールの内容、電話の要点
}
export interface EnteredBy { role: Actor; userId: string; name: string }
/** 取引先の確認状態。取引先が自分で入力した依頼は確定済み、代理入力は確認待ちから始まる。 */
export interface Confirmation { state: "pending" | "confirmed" | "disputed"; at?: string; by?: string; note?: string }

/** 依頼原本。確定時に1回だけ作られ、更新・削除できない(変更は別の履歴として追加する)。 */
export interface OrderOriginal {
  orderId: string; no: string; version: number; receivedAt: string; channel: Channel; enteredBy: EnteredBy;
  requester: { name: string };
  customer: { id: string; code: string; name: string; closingDay: number; showAmountsOnNote: boolean };
  branchName: string;
  input: { menuId: string; optionItemIds: string[]; vehicle?: string; plate?: string; vin?: string; place?: string; placeNote?: string; date?: string; startTime?: string; mode: "book" | "consult"; desiredDeadline?: string; note?: string; contactedAt?: string; sourceNote?: string };
  lines: OrderLine[]; // 確定時の単価・定価・適用ルール・税率
  master: { items: { id: string; code: string; name: string; kind: Item["kind"]; unit: string; listPrice: number; taxRate: number; workMinutes?: number }[]; rules: PriceRule[] };
  attachments: { id: string; name: string; hash: string }[];
  hash: string; // 内容のSHA-256。改ざん検知用
}
export interface Attachment { id: string; orderId: string; name: string; dataUrl: string; hash: string; at: string }

export interface Customer { id: string; code: string; name: string; branches: string[]; closingDay: number; showAmountsOnNote: boolean; billTo?: string; email?: string; }
export interface Partner { id: string; name: string; areas: string[]; invoiceRegistered: boolean; invoiceNo?: string; account?: BankAccount; }

export const STATUS_LABEL: Record<WorkStatus, string> = {
  new: "新規受付", reviewing: "内容確認中", scheduling: "日程調整中", requested: "作業依頼中",
  pending_approval: "承認待ち", confirmed: "施工確定", in_progress: "施工中", done: "施工完了",
  awaiting_receipt: "受領確認待ち", delivered: "納品完了", cancelled: "キャンセル",
};

// ---- 施工報告・サイン・書類 ----
export interface Photo { dataUrl: string; at: string }
export interface Material { itemId: string; qty: number; std: number }
/** 手書きサインは受領確認の記録(法的電子署名ではない)。署名時の明細ハッシュを保持し、明細変更後は流用しない。 */
export interface Signature { dataUrl: string; receiverName: string; signedAt: string; linesHash: string }
export interface WorkReport {
  orderId: string; startedAt?: string; completedAt?: string; partnerId: string;
  before: Photo[]; after: Photo[]; materials: Material[];
  additionalWork?: string; issues?: string; note?: string; signature?: Signature;
}
export interface NoteLine { name: string; qty: number; unit: string; unitPrice: number; taxRate: number }
export interface DocSnapshot {
  no: string; issuerName: string; customerName: string; branchName: string; deliveredOn: string;
  vehicle?: string; plate?: string; lines: NoteLine[]; showAmounts: boolean;
  net: number; tax: number; gross: number; partnerName?: string; receiverName: string; signatureDataUrl?: string; signedAt?: string;
}
export interface DocVersion { version: number; issuedAt: string; reason: string; snapshot: DocSnapshot; voided?: boolean }
export interface Doc {
  id: string; orderId: string; customerId: string; type: "delivery_note"; no: string; versions: DocVersion[];
  sends: { at: string; to: string; mode: "dry-run"; version: number }[];
}
export interface SalesRecord { orderId: string; basisDate: string; net: number; tax: number }
export interface Payable { orderId: string; orderNo: string; deliveredOn: string; partnerId: string; amountNet: number; invoiceRegistered: boolean; status: "confirmed" | "paid"; statementId?: string }
export interface BankAccount { bank: string; branch: string; type: "普通" | "当座"; number: string; holder: string }
export interface StatementItem { orderId: string; orderNo: string; deliveredOn: string; amountNet: number }
export interface Statement {
  id: string; no?: string; partnerId: string; partnerName: string; status: "draft" | "issued" | "paid" | "void"; periodEnd: string;
  items: StatementItem[]; net: number; tax: number; total: number; invoiceRegistered: boolean; registrationNo?: string;
  createdAt: string; issuedAt?: string; paidAt?: string; voidReason?: string;
}

// ---- 請求・入金 ----
export interface InvoiceLine { orderId: string; orderNo: string; deliveredOn: string; description: string; net: number; taxRate: number }
export interface Invoice {
  id: string; customerId: string; customerName: string; no?: string; status: "draft" | "issued" | "void";
  periodEnd: string; dueDate: string; issuedAt?: string; lines: InvoiceLine[];
  byRate: { rate: number; net: number; tax: number }[]; net: number; tax: number; gross: number;
  paid: number; registrationNo: string; voidReason?: string; createdAt: string;
}
export interface Payment {
  id: string; customerId: string; amount: number; fee: number; date: string; method: "bank" | "cash" | "other"; requestKey: string;
  allocations: { invoiceId: string; invoiceNo?: string; amount: number }[]; unallocated: number; createdAt: string;
}

// ---- 仕入 ----
export interface Supplier { id: string; name: string; email?: string; leadDays: number }
export interface POLine { itemId: string; name: string; qty: number; received: number; unitCost: number }
export interface PurchaseOrder {
  id: string; no: string; supplierId: string; supplierName: string; status: "draft" | "ordered" | "partial" | "received" | "cancelled";
  lines: POLine[]; total: number; requestKey: string; createdAt: string; orderedAt?: string; cancelReason?: string; receiptKeys: string[];
}
export interface AuditEntry { id: string; at: string; actor: string; action: string; target: string; before?: unknown; after?: unknown; reason?: string }

// ---- 予定・予約 ----
/** 提携先のシフト(施工を受け付けられる時間帯)。削除は論理削除。 */
export interface Shift { id: string; partnerId: string; date: string; start: string; end: string; note?: string; deleted?: boolean; createdAt: string }
export type AppointmentKind = "meeting" | "visit" | "internal" | "private" | "other";
export const APPOINTMENT_KIND: Record<AppointmentKind, string> = { meeting: "商談", visit: "訪問・外出", internal: "社内・打合せ", private: "私用(予約不可)", other: "その他" };
/** 施工以外の予定(商談など)。担当者が提携先の場合、その時間は予約枠から除外される。 */
export interface Appointment {
  id: string; ownerType: "admin" | "partner"; ownerId: string; // 管理者は "admin"、提携先は partnerId
  kind: AppointmentKind; title: string; date: string; start?: string; end?: string; place?: string; customerId?: string; note?: string;
  status: "planned" | "done" | "cancelled"; createdAt: string; updatedAt: string;
}
/** 予約受付の設定(テナント単位) */
export interface BookingSettings {
  slotMinutes: number; // 開始時刻の刻み
  travelMinutes: number; // 前後の作業との間に空ける時間(移動・準備)
  leadDays: number; // 何日後から予約を受け付けるか(0=当日可)
  horizonDays: number; // 何日先まで受け付けるか
  defaultWorkMinutes: number; // 作業時間が未設定の施工メニューの標準時間
  autoAssign: boolean; // 予約時に空いている提携先へ自動で依頼する
}

// ---- お知らせ・広告バナー ----
export type BannerPlacement = "customer_login" | "customer_request";
/** imageData は縮小済み画像の data URL(Cloud Storage未使用のため)。削除は論理削除。 */
export interface Banner { id: string; title: string; body?: string; imageData?: string; linkUrl?: string; placements: BannerPlacement[]; startDate?: string; endDate?: string; active: boolean; order: number; deleted?: boolean; updatedAt: string }

// ---- 変更管理(第2版 P2) ----
/** 変更したい内容。指定した項目だけが対象。空文字は「消す」。 */
export interface ChangePatch {
  vehicle?: string; plate?: string; vin?: string; requesterName?: string; placeNote?: string; note?: string; desiredDeadline?: string;
  date?: string; startTime?: string; lines?: { itemId: string; qty?: number; unitPrice?: number }[];
}
export interface FieldChange { key: string; label: string; before: string; after: string; approval: boolean }
export type ChangeStatus = "pending" | "approved" | "rejected" | "withdrawn";
/** 受注の変更申請。承認されるまで受注は変わらない。承認・却下・取消の履歴はすべて残る。 */
export interface ChangeRequest {
  id: string; orderId: string; orderNo: string; customerId: string; seq: number; status: ChangeStatus;
  requestedBy: EnteredBy; requestedAt: string; reason: string; patch: ChangePatch; changes: FieldChange[];
  needsApproval: boolean; auto?: boolean; baseRevision: number; appliedRevision?: number;
  decidedBy?: EnteredBy; decidedAt?: string; decisionNote?: string;
}
