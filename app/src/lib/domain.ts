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
  channel: "app" | "phone" | "fax" | "mail" | "other";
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
  invoiced: boolean;
  paid: boolean;
  note?: string;
}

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
