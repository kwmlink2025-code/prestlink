import type { RequestMeta } from "../request";
import type { ChangeRequest, ChangePatch, EnteredBy, OrderOriginal, Attachment, WorkReport, Doc, SalesRecord, Payable, Photo, Order, Customer, Partner, Item, PriceRule, Movement, StockRow, MovementType } from "../domain";

export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string };

/** データ層インターフェース。デモ=インメモリ、本番=Firestore実装に差し替える。 */
export interface Repo extends BillingRepo, PayoutRepo, PurchaseRepo, CatalogRepo, ScheduleRepo, BannerRepo, ChangeRepo {
  tenant(): { name: string; appName: string };
  orders(filter?: { customerId?: string; partnerId?: string; kind?: Order["kind"] }): Promise<Order[]>;
  order(id: string): Promise<Order | undefined>;
  /** 提携先の回答。辞退時は自動依頼がオンなら同じ日時で空いている別の提携先へ再依頼する。 */
  respondAssignment(id: string, res: "approved" | "declined"): Promise<void>;
  advance(id: string, status: Order["status"]): Promise<void>;
  /** 施工依頼の受付(日時は希望日のみ)。依頼原本を同時に1回だけ保存する。 */
  createServiceOrder(input: { customerId: string; branchName: string; itemId: string; vehicle: string; plate: string; date: string; note?: string; meta?: RequestMeta }): Promise<Result<Order>>;
  /** 依頼原本(不変)。移行前の受注には無い。 */
  original(orderId: string): Promise<OrderOriginal | undefined>;
  /** 依頼時の添付(画像)。 */
  attachments(orderId: string): Promise<Attachment[]>;
  /** 取引先による代理入力の確認。自社の受注のみ。確認済みの再実行は何もしない。 */
  confirmRequest(orderId: string, customerId: string, res: "confirmed" | "disputed", by: string, note?: string): Promise<Result>;
  /** 商品注文。価格はサーバー側で解決。requestKeyで二重送信を防止。 */
  placeProductOrder(input: { customerId: string; branchName: string; lines: { itemId: string; qty: number }[]; date: string; deliveryMethod: "own" | "courier"; requestKey: string; channel?: Order["channel"]; note?: string }): Promise<Result<Order>>;
  /** 納品完了: 未納品数量ぶんを売上出庫として台帳に記録(冪等)。在庫不足なら拒否。 */
  deliver(orderId: string): Promise<Result>;
  stock(): Promise<StockRow[]>;
  movements(itemId?: string): Promise<Movement[]>;
  receiveStock(itemId: string, qty: number, reason: string, type?: Extract<MovementType, "purchase_in" | "return">): Promise<Result>;
  /** 棚卸: 実在庫を入力 → 差異を台帳に調整として記録(理由必須) */
  stocktake(itemId: string, actual: number, reason: string): Promise<Result<number>>;
  // --- 施工・サイン・納品書 ---
  startWork(orderId: string, partnerId: string): Promise<Result>;
  report(orderId: string): Promise<WorkReport | undefined>;
  submitReport(orderId: string, partnerId: string, input: { before: Photo[]; after: Photo[]; materials: { itemId: string; qty: number }[]; additionalWork?: string; issues?: string; note?: string }): Promise<Result>;
  /** サイン取得→納品完了→納品書v1発行→売上・委託費計上(冪等)。 */
  signAndDeliver(orderId: string, partnerId: string, input: { signatureDataUrl: string; receiverName: string }): Promise<Result<Doc>>;
  docs(filter?: { customerId?: string; orderId?: string }): Promise<Doc[]>;
  doc(id: string): Promise<Doc | undefined>;
  reissue(docId: string, reason: string): Promise<Result<Doc>>;
  recordSend(docId: string, to: string): Promise<Result>;
  sales(): Promise<SalesRecord[]>;
  payables(partnerId?: string): Promise<Payable[]>;
  customers(): Promise<Customer[]>;
  partners(): Promise<Partner[]>;
  items(kind?: Item["kind"]): Promise<Item[]>;
  priceRules(): Promise<PriceRule[]>;
}

import type { Invoice, Payment } from "../domain";
export interface BillingRepo {
  /** 請求対象(未請求の納品完了)を取引先ごとに集計 */
  billable(cutoff: string): Promise<{ customerId: string; customerName: string; count: number; net: number }[]>;
  /** 請求下書き作成。対象注文を請求に紐付け(二重請求防止)。 */
  createInvoiceDraft(customerId: string, cutoff: string): Promise<Result<Invoice>>;
  issueInvoice(id: string): Promise<Result<Invoice>>;
  /** 取消: 入金がない場合のみ。紐付けを解放し再請求可能にする(履歴は残る)。 */
  voidInvoice(id: string, reason: string): Promise<Result>;
  invoices(filter?: { customerId?: string }): Promise<Invoice[]>;
  invoice(id: string): Promise<Invoice | undefined>;
  /** 入金登録(請求書へ自動充当)。requestKeyで二重登録防止。 */
  recordPayment(input: { customerId: string; amount: number; fee: number; date: string; method: Payment["method"]; requestKey: string }): Promise<Result<Payment>>;
  payments(customerId?: string): Promise<Payment[]>;
}

import type { Statement } from "../domain";
export interface PayoutRepo {
  /** 精算対象(確定済み・未精算)の提携先別集計 */
  payoutsDue(cutoff: string): Promise<{ partnerId: string; partnerName: string; count: number; net: number }[]>;
  createStatement(partnerId: string, cutoff: string): Promise<Result<Statement>>;
  issueStatement(id: string): Promise<Result<Statement>>;
  markStatementPaid(id: string, date: string): Promise<Result>;
  voidStatement(id: string, reason: string): Promise<Result>;
  statements(filter?: { partnerId?: string }): Promise<Statement[]>;
  statement(id: string): Promise<Statement | undefined>;
}

import type { Supplier, PurchaseOrder, Item as _Item, AuditEntry } from "../domain";
import type { Candidate } from "../purchase";
export interface PurchaseRepo {
  suppliers(): Promise<Supplier[]>;
  orderCandidates(): Promise<Candidate[]>;
  purchaseOrders(): Promise<PurchaseOrder[]>;
  /** 発注書(下書き)作成。金額上限・数量検証・requestKeyで二重作成防止。 */
  createPurchaseOrder(input: { supplierId: string; lines: { itemId: string; qty: number }[]; requestKey: string }): Promise<Result<PurchaseOrder>>;
  /** 承認して「発注済」にする(実際の送信はしない=記録のみ)。 */
  approvePurchaseOrder(id: string): Promise<Result<PurchaseOrder>>;
  cancelPurchaseOrder(id: string, reason: string): Promise<Result>;
  /** 入荷(分納可)。在庫台帳に仕入入庫を記録。receiptKeyで二重入荷防止。 */
  receivePurchaseOrder(id: string, qtys: { itemId: string; qty: number }[], receiptKey: string): Promise<Result<PurchaseOrder>>;
}
export interface CatalogRepo {
  saveItem(item: _Item, actor: string): Promise<Result>;
  /** CSV取り込みの反映(プレビュー確認済みの行のみ)。 */
  importItems(items: _Item[], actor: string): Promise<Result<{ created: number; updated: number }>>;
  auditLogs(limit?: number): Promise<AuditEntry[]>;
}

import type { Shift, Appointment, BookingSettings, Order as _Order } from "../domain";
export interface AppointmentInput { id?: string; ownerType: Appointment["ownerType"]; ownerId: string; kind: Appointment["kind"]; title: string; date: string; start?: string; end?: string; place?: string; customerId?: string; note?: string; status?: Appointment["status"] }
export interface ScheduleRepo {
  bookingSettings(): Promise<BookingSettings>;
  saveBookingSettings(s: BookingSettings, actor: string): Promise<Result>;
  shifts(filter?: { partnerId?: string; from?: string; to?: string }): Promise<Shift[]>;
  /** シフトをまとめて登録(重複・不正はすべて拒否) */
  addShifts(partnerId: string, list: { date: string; start: string; end: string; note?: string }[]): Promise<Result<number>>;
  /** シフトの削除(論理削除)。partnerId を渡すと本人のシフトのみ削除可。 */
  deleteShift(id: string, partnerId?: string): Promise<Result>;
  appointments(filter?: { ownerType?: Appointment["ownerType"]; ownerId?: string; from?: string; to?: string }): Promise<Appointment[]>;
  appointment(id: string): Promise<Appointment | undefined>;
  saveAppointment(input: AppointmentInput): Promise<Result<Appointment>>;
  /** 予約枠から施工を申し込む。空きをサーバーで再確認し、自動で提携先へ依頼(回答待ち)。requestKeyで二重送信を防止。 */
  bookService(input: { customerId: string; branchName: string; itemId: string; vehicle: string; plate: string; date: string; start: string; note?: string; requestKey: string; today: string; nowMin: number; meta?: RequestMeta }): Promise<Result<_Order>>;
  /** 管理者が日時と担当を決めて提携先に依頼する(回答待ち)。force=trueでシフト外・重複でも依頼。 */
  assignService(orderId: string, partnerId: string, date: string, start: string, force?: boolean): Promise<Result<_Order>>;
}

import type { Banner } from "../domain";
import type { BannerInput } from "../banner";
export interface BannerRepo {
  /** 削除済みを除く全件(表示順) */
  banners(): Promise<Banner[]>;
  saveBanner(input: BannerInput, actor: string): Promise<Result<Banner>>;
  deleteBanner(id: string, actor: string): Promise<Result>;
}

import type { Decision } from "../change";
export interface ChangeRepo {
  /** 受注ごとの変更申請(古い順)。 */
  changes(orderId: string): Promise<ChangeRequest[]>;
  /** 承認待ちの申請。customerId を渡すとその取引先の分だけ。 */
  pendingChanges(filter?: { customerId?: string }): Promise<ChangeRequest[]>;
  /**
   * 変更申請。承認が要る項目がなければその場で反映(履歴は残る)。要る場合は承認待ちになり、受注は変わらない。
   * customerId を渡すと自社の受注のみ。requestKeyで二重送信を防ぐ。承認待ちは1受注につき1件。
   */
  requestChange(i: { orderId: string; customerId?: string; by: EnteredBy; reason: string; patch: ChangePatch; requestKey: string; today: string }): Promise<Result<ChangeRequest>>;
  /** 承認・却下(相手方のみ)・取り消し(申請者のみ)。処理済みの再実行は何もしない。 */
  decideChange(i: { orderId: string; id: string; customerId?: string; by: EnteredBy; decision: Decision; note?: string }): Promise<Result<ChangeRequest>>;
}
