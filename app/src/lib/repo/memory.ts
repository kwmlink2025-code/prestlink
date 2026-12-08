import type { Repo, Result } from "./types";
import type { ChangeRequest, Banner, OrderOriginal, Attachment, Shift, Appointment, BookingSettings, Supplier, PurchaseOrder, AuditEntry, Statement, Invoice, Payment, Order, Customer, Partner, Item, PriceRule, Movement, OrderLine, WorkReport, Doc, DocSnapshot, SalesRecord, Payable } from "../domain";
import { linesHash } from "../hash";
import { totals } from "../order";
import { jstDate } from "../money";
import { candidates, ORDER_LIMIT_YEN, MAX_QTY } from "../purchase";
import { validateItem } from "../catalog";
import { eligiblePayables, summarizeStatement } from "../payout";
import { ISSUER, eligibleOrders, linesFor, summarize, dueDateOf, allocate, balanceOf } from "../billing";
import { resolvePrice } from "../pricing";
import { DEFAULT_BOOKING, busyOf, decideBooking, reassignCandidate, checkAssign, validateShift, validateBookingSettings, validateAppointment, workMinutesOf } from "../booking";
import { buildOriginal, validateRequest, attachmentHash, type RequestMeta } from "../request";
import { todayJST } from "../dates";
import { validateBanner, forAudit, MAX_BANNERS } from "../banner";
import { toMin } from "../dates";
import { planChange, applyChange, checkDecision } from "../change";

const today = jstDate(new Date().toISOString()); // 日本時間の今日
const plus = (d: number) => jstDate(new Date(Date.now() + d * 864e5).toISOString());

export const customers: Customer[] = [
  { id: "c1", code: "AOK", name: "青木自動車株式会社", branches: ["横浜店", "川崎店"], closingDay: 31, showAmountsOnNote: true, email: "keiri@aoki-demo.example" },
  { id: "c2", code: "SMD", name: "清水モータース", branches: ["本店"], closingDay: 20, showAmountsOnNote: false },
];
export const partners: Partner[] = [
  { id: "B", name: "B（佐藤）", areas: ["横浜", "川崎"], invoiceRegistered: true, invoiceNo: "T1234567890123", account: { bank: "デモ銀行", branch: "横浜支店", type: "普通", number: "1234567", holder: "サトウ タロウ" } },
  { id: "C", name: "C（鈴木）", areas: ["東京", "川崎"], invoiceRegistered: false },
  { id: "D", name: "D（高橋）", areas: ["横浜"], invoiceRegistered: true, invoiceNo: "T9876543210987" },
];
export const suppliers: Supplier[] = [{ id: "sup1", name: "コーティング資材 株式会社(デモ)", email: "order@supplier-demo.example", leadDays: 3 }];
export const items: Item[] = [
  { id: "s1", kind: "service", code: "CT-ULT", name: "ウルトラコート（M）", listPrice: 60000, standardPrice: 48000, cost: 12000, taxRate: 10, unit: "台", workMinutes: 180, partnerFee: 14000, stdMaterials: [{ itemId: "p1", qty: 1 }, { itemId: "p3", qty: 1 }] },
  { id: "s2", kind: "service", code: "CT-STD", name: "スタンダードコート（M）", listPrice: 35000, standardPrice: 28000, cost: 7000, taxRate: 10, unit: "台", workMinutes: 120, partnerFee: 9000, stdMaterials: [{ itemId: "p1", qty: 1 }] },
  { id: "s3", kind: "service", code: "CT-WH", name: "ホイールコート", listPrice: 15000, standardPrice: 12000, cost: 3000, taxRate: 10, unit: "台", workMinutes: 60, partnerFee: 4000 },
  { id: "p1", kind: "product", code: "CHM-A", name: "ガラス系コーティング剤 A（100ml）", listPrice: 20000, standardPrice: 18000, cost: 9000, taxRate: 10, unit: "本", minStock: 10, targetStock: 20, orderUnit: 1, supplierId: "sup1" },
  { id: "p2", kind: "product", code: "CHM-B", name: "メンテナンス剤 B（500ml）", listPrice: 8000, standardPrice: 7000, cost: 3500, taxRate: 10, unit: "本", minStock: 8, targetStock: 24, orderUnit: 6, supplierId: "sup1" },
  { id: "p3", kind: "product", code: "CLT-01", name: "マイクロファイバークロス（10枚）", listPrice: 3000, standardPrice: 2600, cost: 1200, taxRate: 10, unit: "袋", minStock: 10, targetStock: 30, orderUnit: 1, supplierId: "sup1" },
];
export const priceRules: PriceRule[] = [
  { id: "r1", scope: "customer", scopeId: "c1", targetId: "p1", method: "ratio_of_list", value: 70 },
  { id: "r2", scope: "customer", scopeId: "c1", targetId: "s1", method: "discount_rate", value: 25 },
  { id: "r3", scope: "branch", scopeId: "川崎店", targetId: "s1", method: "fixed", value: 42000 },
  { id: "r4", scope: "customer", scopeId: "c2", targetId: "s2", method: "ratio_of_list", value: 75 },
];

function line(itemId: string, qty: number, o: { customerId: string; branchName: string; date: string }, delivered = 0): OrderLine {
  const item = items.find((i) => i.id === itemId)!;
  const price = resolvePrice(item, priceRules, { customerId: o.customerId, branchId: o.branchName, date: o.date });
  return { itemId, qty, deliveredQty: delivered, unitPrice: price.unitPrice, listPrice: item.listPrice, appliedRule: price.ruleId, taxRate: item.taxRate };
}
function mk(o: Partial<Order> & Pick<Order, "id" | "kind" | "customerId" | "branchName" | "status"> & { itemId: string; qty?: number; delivered?: number }): Order {
  const { itemId, qty = 1, delivered = 0, ...rest } = o;
  const date = o.date ?? today;
  return {
    no: `${customers.find((c) => c.id === o.customerId)!.code}-2026-${o.id.padStart(5, "0")}`,
    channel: "app", assignment: "none", invoiced: false, paid: false,
    lines: [line(itemId, qty, { customerId: o.customerId, branchName: o.branchName, date }, delivered)], ...rest,
  };
}
export const seed = (): Order[] => [
  mk({ id: "1001", kind: "service", customerId: "c1", branchName: "横浜店", itemId: "s1", status: "confirmed", vehicle: "プリウス", plate: "横浜 300 あ 12-34", date: today, startTime: "10:00", endTime: "13:00", place: "青木自動車 横浜店", partnerId: "B", assignment: "approved", feeSnapshot: 14000 }),
  mk({ id: "1002", kind: "service", customerId: "c1", branchName: "川崎店", itemId: "s1", status: "pending_approval", vehicle: "アルファード", plate: "川崎 330 す 56-78", date: plus(2), startTime: "10:00", endTime: "14:00", place: "青木自動車 川崎店", partnerId: "B", assignment: "pending", feeSnapshot: 14000 }),
  mk({ id: "1003", kind: "service", customerId: "c2", branchName: "本店", itemId: "s2", status: "new", vehicle: "ヴェゼル", plate: "品川 500 さ 11-22", date: plus(4), channel: "phone", note: "納車前に施工希望" }),
  mk({ id: "1004", kind: "service", customerId: "c2", branchName: "本店", itemId: "s2", status: "awaiting_receipt", vehicle: "N-BOX", plate: "品川 580 ひ 33-44", date: today, startTime: "14:00", endTime: "16:00", partnerId: "C", assignment: "approved", feeSnapshot: 9000 }),
  mk({ id: "2001", kind: "product", customerId: "c1", branchName: "横浜店", itemId: "p1", qty: 3, status: "new", date: plus(1), deliveryMethod: "own" }),
  mk({ id: "2002", kind: "product", customerId: "c2", branchName: "本店", itemId: "p2", qty: 5, delivered: 5, status: "delivered", date: plus(-3), invoiced: true, deliveryMethod: "courier" }),
];
/** デモ用シフト: 今日から3週間。B・Cは平日9-18時、Dは月〜土10-19時 */
export const seedShifts = (): Shift[] => {
  const out: Shift[] = [];
  for (let i = 0; i < 21; i++) {
    const d = plus(i), w = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (w >= 1 && w <= 5) for (const p of ["B", "C"]) out.push({ id: `sh_${p}_${d}`, partnerId: p, date: d, start: "09:00", end: "18:00", createdAt: d });
    if (w >= 1 && w <= 6) out.push({ id: `sh_D_${d}`, partnerId: "D", date: d, start: "10:00", end: "19:00", createdAt: d });
  }
  return out;
};
export const seedAppointments = (): Appointment[] => [
  { id: "ap1", ownerType: "admin", ownerId: "admin", kind: "meeting", title: "新規ディーラー商談（デモ）", date: plus(1), start: "15:00", end: "16:00", place: "先方事務所", status: "planned", createdAt: plus(-1), updatedAt: plus(-1) },
  { id: "ap2", ownerType: "partner", ownerId: "C", kind: "private", title: "私用のため受付不可", date: plus(3), start: "13:00", end: "18:00", status: "planned", createdAt: plus(-1), updatedAt: plus(-1) },
];
export const seedMovements = (): Movement[] => {
  const m = (id: string, itemId: string, type: Movement["type"], qty: number, reason: string, refId?: string): Movement => ({ id, itemId, type, qty, reason, at: plus(-30), refType: refId ? "order" : undefined, refId });
  return [
    m("m1", "p1", "stocktake_adj", 14, "初期在庫"), m("m2", "p2", "stocktake_adj", 9, "初期在庫"), m("m3", "p3", "stocktake_adj", 30, "初期在庫"),
    { ...m("m4", "p2", "sale_out", -5, "納品 SMD-2026-02002", "2002"), at: plus(-3) },
  ];
};

type DB = { shifts: Shift[]; appointments: Appointment[]; booking: BookingSettings; orders: Order[]; movements: Movement[]; keys: Map<string, string>; seq: number; reports: Map<string, WorkReport>; docs: Doc[]; sales: SalesRecord[]; payables: Payable[]; counters: Map<string, number>; invoices: Invoice[]; payments: Payment[]; claims: Map<string, string>; statements: Statement[]; pclaims: Set<string>; pos: PurchaseOrder[]; audit: AuditEntry[]; banners?: Banner[]; originals?: Map<string, OrderOriginal>; attach?: Attachment[]; changes?: ChangeRequest[] };
const g = globalThis as typeof globalThis & { __pl7?: DB };
const db: DB = (g.__pl7 ??= { shifts: seedShifts(), appointments: seedAppointments(), booking: { ...DEFAULT_BOOKING }, orders: seed(), movements: seedMovements(), keys: new Map(), seq: 100, reports: new Map(), docs: [], sales: [], payables: [], counters: new Map(), invoices: [], payments: [], claims: new Map(), statements: [], pclaims: new Set(), pos: [], audit: [] });
const nid = (p: string) => `${p}${++db.seq}`;
const onHand = (itemId: string) => db.movements.filter((m) => m.itemId === itemId).reduce((s, m) => s + m.qty, 0);
const reservedOf = (itemId: string) =>
  db.orders.filter((o) => o.kind === "product" && o.status !== "cancelled" && o.status !== "delivered")
    .flatMap((o) => o.lines).filter((l) => l.itemId === itemId).reduce((s, l) => s + (l.qty - l.deliveredQty), 0);

function buildSnapshot(o: Order, no: string, receiverName: string, sig?: { dataUrl: string; signedAt: string }): DocSnapshot {
  const c = customers.find((x) => x.id === o.customerId)!;
  const t = totals(o);
  return {
    no, issuerName: "KWM LINK デモ事業者", customerName: c.name, branchName: o.branchName, deliveredOn: jstDate(new Date().toISOString()),
    vehicle: o.vehicle, plate: o.plate, showAmounts: c.showAmountsOnNote,
    lines: o.lines.map((l) => { const it = items.find((i) => i.id === l.itemId)!; return { name: it.name, qty: l.qty, unit: it.unit, unitPrice: l.unitPrice, taxRate: l.taxRate }; }),
    net: t.net, tax: t.tax, gross: t.gross, partnerName: partners.find((p) => p.id === o.partnerId)?.name,
    receiverName, signatureDataUrl: sig?.dataUrl, signedAt: sig?.signedAt,
  };
}
function nextNo(customerId: string) {
  const c = customers.find((x) => x.id === customerId)!;
  const key = `${c.code}-${new Date().getFullYear()}`;
  const n = (db.counters.get(key) ?? 0) + 1;
  db.counters.set(key, n);
  return `DN-${key}-${String(n).padStart(4, "0")}`;
}
const myOrder = (id: string, partnerId: string) => { const o = db.orders.find((x) => x.id === id); return o && o.kind === "service" && o.partnerId === partnerId && o.assignment === "approved" ? o : undefined; };
const validImg = (u: string) => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(u) && u.length < 3_000_000;

/** 施工依頼の受注と依頼原本を同時に作る。extra は予約で決まった日時・担当など(原本にも反映する)。 */
function createWithOriginal(i: { customerId: string; branchName: string; itemId: string; vehicle: string; plate: string; date: string; note?: string; meta?: RequestMeta }, extra: Partial<Order>): Result<Order> {
  const c = customers.find((x) => x.id === i.customerId);
  if (!c || !c.branches.includes(i.branchName)) return { ok: false, error: "店舗が正しくありません" };
  const now = new Date().toISOString();
  const meta: RequestMeta = i.meta ?? { request: { requesterName: "（未記録）", optionItemIds: [] }, channel: "app", enteredBy: { role: "customer", userId: "unknown", name: "（未記録）" } };
  const err = validateRequest({ menuId: i.itemId, vehicle: i.vehicle, plate: i.plate, note: i.note, requesterName: meta.request.requesterName, vin: meta.request.vin, placeNote: meta.request.placeNote, desiredDeadline: meta.request.desiredDeadline, optionItemIds: meta.request.optionItemIds, attachments: meta.attachments ?? [], contactedAt: meta.request.contactedAt, sourceNote: meta.request.sourceNote }, { today: todayJST(), serviceIds: items.filter((x) => x.kind === "service").map((x) => x.id) });
  if (err) return { ok: false, error: err };
  const id = String(1000 + db.orders.filter((o) => o.kind === "service").length + 1 + db.seq);
  const o = mk({ id, kind: "service", customerId: i.customerId, branchName: i.branchName, itemId: i.itemId, status: "new", vehicle: i.vehicle, plate: i.plate, date: i.date, note: i.note, channel: meta.channel });
  const ctx = { customerId: i.customerId, branchName: i.branchName, date: i.date };
  o.lines.push(...meta.request.optionItemIds.map((x) => line(x, 1, ctx)));
  Object.assign(o, extra, { request: meta.request, enteredBy: meta.enteredBy, receivedAt: now, confirmation: meta.channel === "app" ? { state: "confirmed" as const, at: now, by: meta.enteredBy.userId } : { state: "pending" as const } });
  const atts: Attachment[] = (meta.attachments ?? []).map((a, n) => ({ id: `${id}-${n + 1}`, orderId: id, name: a.name.trim(), dataUrl: a.dataUrl, hash: attachmentHash(a.dataUrl), at: now }));
  const original = deepFreeze(buildOriginal({ order: o, customer: c, items, rules: priceRules, menuId: i.itemId, meta, attachments: atts }));
  (db.originals ??= new Map()).set(id, original);
  (db.attach ??= []).push(...atts.map((a) => Object.freeze(a)));
  db.orders.unshift(o);
  return { ok: true, value: o };
}
function deepFreeze<T>(v: T): T { if (v && typeof v === "object") { Object.values(v).forEach(deepFreeze); Object.freeze(v); } return v; }

export const memoryRepo: Repo = {
  tenant: () => ({ name: "KWM LINK デモ事業者", appName: "PrestLink" }),
  async orders(f) {
    return db.orders.filter((o) => (!f?.customerId || o.customerId === f.customerId) && (!f?.partnerId || o.partnerId === f.partnerId) && (!f?.kind || o.kind === f.kind));
  },
  async order(id) { return db.orders.find((o) => o.id === id); },
  async respondAssignment(id, res) {
    const o = db.orders.find((x) => x.id === id);
    if (!o || o.assignment !== "pending") return; // 冪等: 回答済みは無視
    if (res === "approved") { o.assignment = "approved"; o.status = "confirmed"; return; }
    o.declinedBy = [...new Set([...(o.declinedBy ?? []), o.partnerId!])];
    const next = reassignCandidate(o, db.shifts, db.orders, db.appointments, db.booking);
    if (next) { o.partnerId = next; o.assignment = "pending"; o.status = "pending_approval"; } // 別の提携先へ自動で再依頼
    else { o.assignment = "none"; o.partnerId = undefined; o.status = "scheduling"; } // 管理者対応(例外)
  },
  async advance(id, status) {
    const o = db.orders.find((x) => x.id === id);
    if (o && status === "delivered" && o.changePending) return; // 承認待ちの変更があるうちは納品完了にしない
    if (o && !(o.kind === "product" && status === "delivered")) o.status = status; // 商品の納品完了は deliver() 経由のみ(在庫台帳に記録)
  },
  async createServiceOrder(i) { return createWithOriginal(i, {}); },
  async original(orderId) { return db.originals?.get(orderId); },
  async attachments(orderId) { return (db.attach ?? []).filter((a) => a.orderId === orderId); },
  async confirmRequest(orderId, customerId, res, by, note) {
    const o = db.orders.find((x) => x.id === orderId && x.customerId === customerId);
    if (!o || !o.confirmation) return { ok: false, error: "依頼が見つかりません" };
    if (o.confirmation.state === res) return { ok: true, value: undefined }; // 冪等
    if (o.confirmation.state === "confirmed") return { ok: false, error: "すでに確認済みです" };
    if (res === "disputed" && !note?.trim()) return { ok: false, error: "相違している内容を入力してください" };
    const before = o.confirmation;
    o.confirmation = { state: res, at: new Date().toISOString(), by, note: note?.trim() || undefined };
    db.audit.push({ id: nid("a"), at: o.confirmation.at!, actor: by, action: `order.request.${res}`, target: o.id, before, after: o.confirmation });
    return { ok: true, value: undefined };
  },
  async changes(orderId) { return (db.changes ?? []).filter((c) => c.orderId === orderId).sort((a, b) => a.seq - b.seq); },
  async pendingChanges(f) { return (db.changes ?? []).filter((c) => c.status === "pending" && (!f?.customerId || c.customerId === f.customerId)); },
  async requestChange(i) {
    const prev = db.keys.get(i.requestKey);
    if (prev) { const c = (db.changes ?? []).find((x) => x.id === prev); if (c) return { ok: true, value: c }; } // 二重送信
    const o = db.orders.find((x) => x.id === i.orderId && (!i.customerId || x.customerId === i.customerId));
    if (!o) return { ok: false, error: "依頼が見つかりません" };
    const plan = planChange(o, i.patch, i.reason, { today: i.today, role: i.by.role, nameOf: (id) => items.find((x) => x.id === id)?.name ?? id });
    if ("error" in plan) return { ok: false, error: plan.error };
    const now = new Date().toISOString();
    const seq = (o.changeSeq ?? 0) + 1;
    const cr: ChangeRequest = { id: `${o.id}-c${seq}`, orderId: o.id, orderNo: o.no, customerId: o.customerId, seq, status: "pending", requestedBy: i.by, requestedAt: now, reason: i.reason.trim(), patch: i.patch, changes: plan.changes, needsApproval: plan.needsApproval, baseRevision: o.revision ?? 0 };
    o.changeSeq = seq;
    if (!plan.needsApproval) {
      applyChange(o, cr);
      Object.assign(cr, { status: "approved", auto: true, appliedRevision: o.revision, decidedBy: i.by, decidedAt: now });
    } else o.changePending = true;
    (db.changes ??= []).push(cr);
    db.keys.set(i.requestKey, cr.id);
    db.audit.push({ id: nid("a"), at: now, actor: i.by.name, action: cr.auto ? "order.change.applied" : "order.change.requested", target: o.id, after: { id: cr.id, changes: cr.changes }, reason: cr.reason });
    return { ok: true, value: cr };
  },
  async decideChange(i) {
    const cr = (db.changes ?? []).find((x) => x.id === i.id && x.orderId === i.orderId && (!i.customerId || x.customerId === i.customerId));
    const o = db.orders.find((x) => x.id === i.orderId);
    if (!cr || !o) return { ok: false, error: "申請が見つかりません" };
    const want = i.decision === "approve" ? "approved" : i.decision === "reject" ? "rejected" : "withdrawn";
    if (cr.status === want) return { ok: true, value: cr }; // 冪等
    const e = checkDecision(cr, o, i.by, i.decision, i.note);
    if (e) return { ok: false, error: e };
    const now = new Date().toISOString();
    if (i.decision === "approve") { applyChange(o, cr); cr.appliedRevision = o.revision; }
    o.changePending = false;
    Object.assign(cr, { status: want, decidedBy: i.by, decidedAt: now, decisionNote: i.note?.trim() || undefined });
    db.audit.push({ id: nid("a"), at: now, actor: i.by.name, action: `order.change.${want}`, target: o.id, after: { id: cr.id }, reason: i.note?.trim() });
    return { ok: true, value: cr };
  },
  async placeProductOrder(i) {
    const prev = db.keys.get(i.requestKey);
    if (prev) return { ok: true, value: db.orders.find((o) => o.id === prev)! }; // 二重送信は同じ注文を返す
    const want = new Map<string, number>();
    for (const l of i.lines) {
      const item = items.find((x) => x.id === l.itemId);
      if (!item || item.kind !== "product") return { ok: false, error: "商品が不正です" };
      if (!Number.isInteger(l.qty) || l.qty <= 0 || l.qty > 9999) return { ok: false, error: "数量が不正です" };
      want.set(l.itemId, (want.get(l.itemId) ?? 0) + l.qty);
    }
    if (want.size === 0) return { ok: false, error: "商品を1つ以上選んでください" };
    const id = String(2000 + db.orders.filter((o) => o.kind === "product").length + 1 + db.seq);
    const base = { customerId: i.customerId, branchName: i.branchName, date: i.date };
    const o: Order = {
      id, no: `${customers.find((c) => c.id === i.customerId)!.code}-2026-${id.padStart(5, "0")}`, kind: "product",
      customerId: i.customerId, branchName: i.branchName, channel: i.channel ?? "app", status: "new", assignment: "none", invoiced: false, paid: false,
      date: i.date, deliveryMethod: i.deliveryMethod, note: i.note, lines: [...want].map(([itemId, qty]) => line(itemId, qty, base)),
    };
    db.orders.unshift(o);
    db.keys.set(i.requestKey, id);
    return { ok: true, value: o };
  },
  async deliver(orderId) {
    const o = db.orders.find((x) => x.id === orderId);
    if (!o || o.kind !== "product") return { ok: false, error: "注文が見つかりません" };
    if (o.status === "delivered") return { ok: true, value: undefined }; // 冪等
    if (o.status === "cancelled") return { ok: false, error: "キャンセル済みです" };
    if (o.changePending) return { ok: false, error: "承認待ちの変更申請があります。先に処理してください" };
    for (const l of o.lines) {
      const rest = l.qty - l.deliveredQty;
      if (rest > onHand(l.itemId)) return { ok: false, error: `在庫不足: ${items.find((x) => x.id === l.itemId)!.name}（在庫${onHand(l.itemId)}、必要${rest}）` };
    }
    for (const l of o.lines) {
      const rest = l.qty - l.deliveredQty;
      if (rest > 0) db.movements.push({ id: nid("m"), itemId: l.itemId, type: "sale_out", qty: -rest, refType: "order", refId: o.id, reason: `納品 ${o.no}`, at: new Date().toISOString() });
      l.deliveredQty = l.qty;
    }
    o.status = "delivered";
    o.deliveredAt = new Date().toISOString();
    { const t = totals(o); db.sales.push({ orderId: o.id, basisDate: jstDate(o.deliveredAt), net: t.net, tax: t.tax }); }
    return { ok: true, value: undefined };
  },
  async stock() {
    return items.filter((i) => i.kind === "product").map((item) => {
      const oh = onHand(item.id), rs = reservedOf(item.id);
      return { item, onHand: oh, reserved: rs, available: oh - rs };
    });
  },
  async movements(itemId) { return db.movements.filter((m) => !itemId || m.itemId === itemId).slice().reverse(); },
  async receiveStock(itemId, qty, reason, type = "purchase_in") {
    if (!items.find((i) => i.id === itemId && i.kind === "product")) return { ok: false, error: "商品が不正です" };
    if (!Number.isInteger(qty) || qty <= 0) return { ok: false, error: "数量が不正です" };
    db.movements.push({ id: nid("m"), itemId, type, qty, reason: reason || "入庫", at: new Date().toISOString() });
    return { ok: true, value: undefined };
  },
  async stocktake(itemId, actual, reason) {
    if (!reason.trim()) return { ok: false, error: "差異の理由は必須です" };
    if (!Number.isInteger(actual) || actual < 0) return { ok: false, error: "実在庫が不正です" };
    const diff = actual - onHand(itemId);
    if (diff !== 0) db.movements.push({ id: nid("m"), itemId, type: "stocktake_adj", qty: diff, reason: `棚卸: ${reason}`, at: new Date().toISOString() });
    return { ok: true, value: diff };
  },
  async startWork(orderId, partnerId) {
    const o = myOrder(orderId, partnerId);
    if (!o) return { ok: false, error: "依頼が見つかりません" };
    if (o.status === "in_progress") return { ok: true, value: undefined };
    if (o.status !== "confirmed") return { ok: false, error: "施工確定済みの依頼のみ開始できます" };
    o.status = "in_progress";
    db.reports.set(orderId, { orderId, partnerId, startedAt: new Date().toISOString(), before: [], after: [], materials: [] });
    return { ok: true, value: undefined };
  },
  async report(orderId) { return db.reports.get(orderId); },
  async submitReport(orderId, partnerId, input) {
    const o = myOrder(orderId, partnerId);
    const r = db.reports.get(orderId);
    if (!o || !r) return { ok: false, error: "作業が開始されていません" };
    if (o.status === "awaiting_receipt") return { ok: true, value: undefined }; // 冪等
    if (o.status !== "in_progress") return { ok: false, error: "報告できる状態ではありません" };
    if (input.before.length < 1 || input.after.length < 1) return { ok: false, error: "施工前と施工後の写真を1枚以上登録してください" };
    if (![...input.before, ...input.after].every((p) => validImg(p.dataUrl))) return { ok: false, error: "写真の形式またはサイズが不正です" };
    const std = new Map((items.find((i) => i.id === o.lines[0].itemId)?.stdMaterials ?? []).map((m) => [m.itemId, m.qty]));
    const mats = input.materials.filter((m) => m.qty > 0);
    for (const m of mats) {
      if (!Number.isInteger(m.qty) || m.qty > 999 || !items.find((i) => i.id === m.itemId && i.kind === "product")) return { ok: false, error: "使用材料が不正です" };
      if (m.qty > onHand(m.itemId)) return { ok: false, error: `在庫不足: ${items.find((i) => i.id === m.itemId)!.name}（在庫${onHand(m.itemId)}）。管理者に連絡してください` };
    }
    for (const m of mats) db.movements.push({ id: nid("m"), itemId: m.itemId, type: "work_use", qty: -m.qty, refType: "order", refId: o.id, reason: `施工使用 ${o.no}`, at: new Date().toISOString() });
    Object.assign(r, { before: input.before, after: input.after, materials: mats.map((m) => ({ ...m, std: std.get(m.itemId) ?? 0 })), additionalWork: input.additionalWork, issues: input.issues, note: input.note, completedAt: new Date().toISOString() });
    o.status = "awaiting_receipt";
    return { ok: true, value: undefined };
  },
  async signAndDeliver(orderId, partnerId, input) {
    const o = myOrder(orderId, partnerId);
    if (!o) return { ok: false, error: "依頼が見つかりません" };
    const existing = db.docs.find((d) => d.orderId === orderId);
    if (existing) return { ok: true, value: existing }; // 冪等: 二重発行しない
    if (o.changePending) return { ok: false, error: "承認待ちの変更申請があります。納品書は、承認または却下のあとに発行できます" };
    if (o.status !== "awaiting_receipt") return { ok: false, error: "施工完了報告後にサインできます" };
    if (!input.receiverName.trim()) return { ok: false, error: "受領者名を入力してください" };
    if (!validImg(input.signatureDataUrl)) return { ok: false, error: "サインを入力してください" };
    const r = db.reports.get(orderId) ?? { orderId, partnerId, before: [], after: [], materials: [] } as WorkReport; // 報告なしの案件(管理者代理入力等)でも動作
    db.reports.set(orderId, r);
    const signedAt = new Date().toISOString();
    r.signature = { dataUrl: input.signatureDataUrl, receiverName: input.receiverName.trim(), signedAt, linesHash: linesHash(o.lines) };
    o.status = "delivered";
    o.deliveredAt = signedAt;
    const no = nextNo(o.customerId);
    const doc: Doc = { id: nid("d"), orderId, customerId: o.customerId, type: "delivery_note", no, sends: [],
      versions: [{ version: 1, issuedAt: signedAt, reason: "初回発行", snapshot: buildSnapshot(o, no, r.signature.receiverName, { dataUrl: r.signature.dataUrl, signedAt }) }] };
    db.docs.push(doc);
    const t = totals(o);
    db.sales.push({ orderId, basisDate: jstDate(signedAt), net: t.net, tax: t.tax }); // 売上計上=納品完了(受領確認)時
    const pt = partners.find((p) => p.id === partnerId)!;
    if (o.feeSnapshot != null) db.payables.push({ orderId, orderNo: o.no, deliveredOn: jstDate(signedAt), partnerId, amountNet: o.feeSnapshot, invoiceRegistered: pt.invoiceRegistered, status: "confirmed" });
    return { ok: true, value: doc };
  },
  async docs(f) { return db.docs.filter((d) => (!f?.customerId || d.customerId === f.customerId) && (!f?.orderId || d.orderId === f.orderId)); },
  async doc(id) { return db.docs.find((d) => d.id === id); },
  async reissue(docId, reason) {
    const d = db.docs.find((x) => x.id === docId);
    if (!d) return { ok: false, error: "書類が見つかりません" };
    if (!reason.trim()) return { ok: false, error: "訂正理由は必須です" };
    const o = db.orders.find((x) => x.id === d.orderId)!;
    const prev = d.versions[d.versions.length - 1];
    const sig = db.reports.get(d.orderId)?.signature;
    const stale = sig && sig.linesHash !== linesHash(o.lines); // 明細が変わっていればサインは流用しない
    prev.voided = true;
    d.versions.push({ version: prev.version + 1, issuedAt: new Date().toISOString(), reason, snapshot: { ...buildSnapshot(o, d.no, prev.snapshot.receiverName, stale ? undefined : sig && { dataUrl: sig.dataUrl, signedAt: sig.signedAt }), deliveredOn: prev.snapshot.deliveredOn } });
    return { ok: true, value: d };
  },
  async recordSend(docId, to) {
    const d = db.docs.find((x) => x.id === docId);
    if (!d) return { ok: false, error: "書類が見つかりません" };
    d.sends.push({ at: new Date().toISOString(), to, mode: "dry-run", version: d.versions.length }); // 実送信はしない(外部連携は承認後)
    return { ok: true, value: undefined };
  },
  async sales() { return db.sales; },
  async payables(partnerId) { return db.payables.filter((p) => !partnerId || p.partnerId === partnerId); },
  async billable(cutoff) {
    return customers.map((c) => { const os = eligibleOrders(db.orders, c.id, cutoff); return { customerId: c.id, customerName: c.name, count: os.length, net: os.reduce((s, o) => s + totals(o).net, 0) }; }).filter((x) => x.count > 0);
  },
  async createInvoiceDraft(customerId, cutoff) {
    const c = customers.find((x) => x.id === customerId);
    if (!c) return { ok: false, error: "取引先が不正です" };
    const os = eligibleOrders(db.orders, customerId, cutoff).filter((o) => !db.claims.has(o.id));
    if (os.length === 0) return { ok: false, error: "請求対象がありません" };
    const lines = linesFor(os, items), sum = summarize(lines);
    const inv: Invoice = { id: nid("inv"), customerId, customerName: c.name, status: "draft", periodEnd: cutoff, dueDate: dueDateOf(cutoff), lines, ...sum, paid: 0, registrationNo: ISSUER.registrationNo, createdAt: new Date().toISOString() };
    db.invoices.push(inv);
    os.forEach((o) => { db.claims.set(o.id, inv.id); o.invoiced = true; }); // 請求への紐付け(二重請求防止)
    return { ok: true, value: inv };
  },
  async issueInvoice(id) {
    const inv = db.invoices.find((x) => x.id === id);
    if (!inv) return { ok: false, error: "請求書が見つかりません" };
    if (inv.status === "issued") return { ok: true, value: inv };
    if (inv.status !== "draft") return { ok: false, error: "発行できない状態です" };
    const c = customers.find((x) => x.id === inv.customerId)!;
    const key = `iv-${c.code}-${inv.periodEnd.slice(0, 4)}`;
    const n = (db.counters.get(key) ?? 0) + 1; db.counters.set(key, n);
    inv.no = `IV-${c.code}-${inv.periodEnd.slice(0, 4)}-${String(n).padStart(4, "0")}`;
    inv.status = "issued"; inv.issuedAt = new Date().toISOString();
    return { ok: true, value: inv };
  },
  async voidInvoice(id, reason) {
    const inv = db.invoices.find((x) => x.id === id);
    if (!inv || inv.status === "void") return { ok: false, error: "請求書が見つかりません" };
    if (!reason.trim()) return { ok: false, error: "取消理由は必須です" };
    if (inv.paid > 0) return { ok: false, error: "入金済みの請求書は取り消せません（返金・訂正の手続きが必要です）" };
    inv.status = "void"; inv.voidReason = reason;
    inv.lines.forEach((l) => { db.claims.delete(l.orderId); const o = db.orders.find((x) => x.id === l.orderId); if (o) o.invoiced = false; });
    return { ok: true, value: undefined };
  },
  async invoices(f) { return db.invoices.filter((i) => !f?.customerId || i.customerId === f.customerId).slice().reverse(); },
  async invoice(id) { return db.invoices.find((x) => x.id === id); },
  async recordPayment(i) {
    const prev = db.payments.find((p) => p.requestKey === i.requestKey);
    if (prev) return { ok: true, value: prev };
    if (!Number.isInteger(i.amount) || i.amount <= 0 || i.amount > 1_000_000_000) return { ok: false, error: "入金額が不正です" };
    if (!Number.isInteger(i.fee) || i.fee < 0 || i.fee > i.amount) return { ok: false, error: "振込手数料が不正です" };
    if (!customers.find((c) => c.id === i.customerId)) return { ok: false, error: "取引先が不正です" };
    // 振込手数料を差し引かれて入金される場合は「入金額＋手数料」を消込対象とする
    const open = db.invoices.filter((x) => x.customerId === i.customerId && x.status === "issued" && balanceOf(x) > 0);
    const { allocations, unallocated } = allocate(i.amount + i.fee, open);
    const p: Payment = { id: nid("pay"), customerId: i.customerId, amount: i.amount, fee: i.fee, date: i.date, method: i.method, requestKey: i.requestKey, allocations, unallocated, createdAt: new Date().toISOString() };
    allocations.forEach((a) => { db.invoices.find((x) => x.id === a.invoiceId)!.paid += a.amount; });
    db.payments.push(p);
    return { ok: true, value: p };
  },
  async payments(customerId) { return db.payments.filter((p) => !customerId || p.customerId === customerId).slice().reverse(); },
  async payoutsDue(cutoff) {
    return partners.map((pt) => { const ps = eligiblePayables(db.payables, pt.id, cutoff, db.pclaims); return { partnerId: pt.id, partnerName: pt.name, count: ps.length, net: ps.reduce((s, x) => s + x.amountNet, 0) }; }).filter((x) => x.count > 0);
  },
  async createStatement(partnerId, cutoff) {
    const pt = partners.find((x) => x.id === partnerId);
    if (!pt) return { ok: false, error: "提携先が不正です" };
    const ps = eligiblePayables(db.payables, partnerId, cutoff, db.pclaims);
    if (ps.length === 0) return { ok: false, error: "精算対象がありません" };
    const itemsS = ps.map((x) => ({ orderId: x.orderId, orderNo: x.orderNo, deliveredOn: x.deliveredOn, amountNet: x.amountNet }));
    const st: Statement = { id: nid("ps"), partnerId, partnerName: pt.name, status: "draft", periodEnd: cutoff, items: itemsS, ...summarizeStatement(itemsS, pt.invoiceRegistered), invoiceRegistered: pt.invoiceRegistered, registrationNo: pt.invoiceNo, createdAt: new Date().toISOString() };
    db.statements.push(st);
    ps.forEach((x) => { db.pclaims.add(x.orderId); x.statementId = st.id; });
    return { ok: true, value: st };
  },
  async issueStatement(id) {
    const st = db.statements.find((x) => x.id === id);
    if (!st) return { ok: false, error: "支払明細書が見つかりません" };
    if (st.status === "issued") return { ok: true, value: st };
    if (st.status !== "draft") return { ok: false, error: "発行できない状態です" };
    const key = `ps-${st.partnerId}-${st.periodEnd.slice(0, 4)}`;
    const n = (db.counters.get(key) ?? 0) + 1; db.counters.set(key, n);
    st.no = `PS-${st.partnerId}-${st.periodEnd.slice(0, 4)}-${String(n).padStart(4, "0")}`; st.status = "issued"; st.issuedAt = new Date().toISOString();
    return { ok: true, value: st };
  },
  async markStatementPaid(id, date) {
    const st = db.statements.find((x) => x.id === id);
    if (!st || (st.status !== "issued" && st.status !== "paid")) return { ok: false, error: "発行済みの支払明細書のみ支払済にできます" };
    if (st.status === "paid") return { ok: true, value: undefined };
    st.status = "paid"; st.paidAt = date;
    db.payables.filter((p) => p.statementId === id).forEach((p) => { p.status = "paid"; });
    return { ok: true, value: undefined };
  },
  async voidStatement(id, reason) {
    const st = db.statements.find((x) => x.id === id);
    if (!st || st.status === "void" || st.status === "paid") return { ok: false, error: "取り消せません（支払済みは対象外）" };
    if (!reason.trim()) return { ok: false, error: "取消理由は必須です" };
    st.status = "void"; st.voidReason = reason;
    st.items.forEach((i) => { db.pclaims.delete(i.orderId); const p = db.payables.find((x) => x.orderId === i.orderId); if (p) p.statementId = undefined; });
    return { ok: true, value: undefined };
  },
  async statements(f) { return db.statements.filter((x) => !f?.partnerId || x.partnerId === f.partnerId).slice().reverse(); },
  async statement(id) { return db.statements.find((x) => x.id === id); },
  async suppliers() { return suppliers; },
  async orderCandidates() { return candidates(await memoryRepo.stock(), db.pos); },
  async purchaseOrders() { return db.pos.slice().reverse(); },
  async createPurchaseOrder(i) {
    const prev = db.pos.find((p) => p.requestKey === i.requestKey);
    if (prev) return { ok: true, value: prev };
    const sup = suppliers.find((x) => x.id === i.supplierId);
    if (!sup) return { ok: false, error: "仕入先が不正です" };
    const merged = new Map<string, number>();
    for (const l of i.lines) {
      const it = items.find((x) => x.id === l.itemId && x.kind === "product");
      if (!it) return { ok: false, error: "商品が不正です" };
      if (it.supplierId && it.supplierId !== sup.id) return { ok: false, error: `${it.name} はこの仕入先の取扱いではありません` };
      if (!Number.isInteger(l.qty) || l.qty <= 0 || l.qty > MAX_QTY) return { ok: false, error: "数量が不正です（異常数量の検知）" };
      merged.set(l.itemId, (merged.get(l.itemId) ?? 0) + l.qty);
    }
    if (merged.size === 0) return { ok: false, error: "明細がありません" };
    const lines = [...merged].map(([itemId, qty]) => { const it = items.find((x) => x.id === itemId)!; return { itemId, name: it.name, qty, received: 0, unitCost: it.cost }; });
    const total = lines.reduce((a, l) => a + l.qty * l.unitCost, 0);
    if (total > ORDER_LIMIT_YEN) return { ok: false, error: `1回の発注上限（${ORDER_LIMIT_YEN.toLocaleString()}円）を超えています` };
    const n = (db.counters.get("po-2026") ?? 0) + 1; db.counters.set("po-2026", n);
    const po: PurchaseOrder = { id: nid("po"), no: `PO-2026-${String(n).padStart(4, "0")}`, supplierId: sup.id, supplierName: sup.name, status: "draft", lines, total, requestKey: i.requestKey, createdAt: new Date().toISOString(), receiptKeys: [] };
    db.pos.push(po);
    return { ok: true, value: po };
  },
  async approvePurchaseOrder(id) {
    const po = db.pos.find((p) => p.id === id);
    if (!po) return { ok: false, error: "発注書が見つかりません" };
    if (po.status === "ordered") return { ok: true, value: po };
    if (po.status !== "draft") return { ok: false, error: "承認できない状態です" };
    po.status = "ordered"; po.orderedAt = new Date().toISOString(); // 送信はしない(記録のみ)
    return { ok: true, value: po };
  },
  async cancelPurchaseOrder(id, reason) {
    const po = db.pos.find((p) => p.id === id);
    if (!po || po.status === "cancelled") return { ok: false, error: "発注書が見つかりません" };
    if (!reason.trim()) return { ok: false, error: "取消理由は必須です" };
    if (po.lines.some((l) => l.received > 0)) return { ok: false, error: "入荷済みの発注書は取り消せません" };
    po.status = "cancelled"; po.cancelReason = reason;
    return { ok: true, value: undefined };
  },
  async receivePurchaseOrder(id, qtys, receiptKey) {
    const po = db.pos.find((p) => p.id === id);
    if (!po) return { ok: false, error: "発注書が見つかりません" };
    if (po.receiptKeys.includes(receiptKey)) return { ok: true, value: po }; // 二重入荷防止
    if (po.status !== "ordered" && po.status !== "partial") return { ok: false, error: "発注済みの発注書のみ入荷できます" };
    const add = qtys.filter((q) => q.qty > 0);
    if (add.length === 0) return { ok: false, error: "入荷数量を入力してください" };
    for (const q of add) { const l = po.lines.find((x) => x.itemId === q.itemId); if (!l || !Number.isInteger(q.qty) || q.qty > l.qty - l.received) return { ok: false, error: "入荷数量が発注残を超えています" }; }
    for (const q of add) { po.lines.find((x) => x.itemId === q.itemId)!.received += q.qty; db.movements.push({ id: nid("m"), itemId: q.itemId, type: "purchase_in", qty: q.qty, refType: "purchase", refId: po.id, reason: `入荷 ${po.no}`, at: new Date().toISOString() }); }
    po.receiptKeys.push(receiptKey);
    po.status = po.lines.every((l) => l.received >= l.qty) ? "received" : "partial";
    return { ok: true, value: po };
  },
  async saveItem(item, actor) {
    const errs = validateItem(item);
    if (errs.length) return { ok: false, error: errs.join(" / ") };
    const idx = items.findIndex((x) => x.id === item.id || x.code === item.code);
    const before = idx >= 0 ? { ...items[idx] } : undefined;
    if (idx >= 0) items[idx] = { ...items[idx], ...item, id: items[idx].id }; else items.push(item);
    db.audit.push({ id: nid("a"), at: new Date().toISOString(), actor, action: before ? "item.update" : "item.create", target: item.code, before, after: item });
    return { ok: true, value: undefined };
  },
  async importItems(rows, actor) {
    let created = 0, updated = 0;
    for (const r of rows) { const e = validateItem(r); if (e.length) return { ok: false, error: `${r.code}: ${e.join(" / ")}` }; }
    for (const r of rows) { const ex = items.some((x) => x.code === r.code); const res = await memoryRepo.saveItem(r, actor); if (!res.ok) return res; ex ? updated++ : created++; }
    return { ok: true, value: { created, updated } };
  },
  async auditLogs(limit = 50) { return db.audit.slice(-limit).reverse(); },
  // ---- バナー ----
  async banners() { return (db.banners ?? []).filter((b) => !b.deleted).sort((a, b) => a.order - b.order); },
  async saveBanner(input, actor) {
    const e = validateBanner(input); if (e) return { ok: false, error: e };
    const list = (db.banners ??= []);
    const i = list.findIndex((b) => b.id === input.id && !b.deleted);
    if (input.id && i < 0) return { ok: false, error: "バナーが見つかりません" };
    if (!input.id && list.filter((b) => !b.deleted).length >= MAX_BANNERS) return { ok: false, error: `バナーは${MAX_BANNERS}件までです` };
    const before = list[i];
    const next: Banner = { ...input, id: before?.id ?? nid("bn"), updatedAt: new Date().toISOString() };
    if (before) list[i] = next; else list.push(next);
    db.audit.push({ id: nid("a"), at: next.updatedAt, actor, action: "banner.save", target: next.id, before: before && forAudit(before), after: forAudit(next) });
    return { ok: true, value: next };
  },
  async deleteBanner(id, actor) {
    const b = (db.banners ?? []).find((x) => x.id === id && !x.deleted);
    if (!b) return { ok: false, error: "バナーが見つかりません" };
    b.deleted = true; b.updatedAt = new Date().toISOString();
    db.audit.push({ id: nid("a"), at: b.updatedAt, actor, action: "banner.delete", target: id, before: forAudit(b) });
    return { ok: true, value: undefined };
  },
  // ---- 予定・予約 ----
  async bookingSettings() { return { ...db.booking }; },
  async saveBookingSettings(x, actor) {
    const e = validateBookingSettings(x); if (e) return { ok: false, error: e };
    db.audit.push({ id: nid("a"), at: new Date().toISOString(), actor, action: "settings.booking", target: "booking", before: db.booking, after: x });
    db.booking = { ...x }; return { ok: true, value: undefined };
  },
  async shifts(f) { return db.shifts.filter((x) => !x.deleted && (!f?.partnerId || x.partnerId === f.partnerId) && (!f?.from || x.date >= f.from) && (!f?.to || x.date <= f.to)).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`)); },
  async addShifts(partnerId, list) {
    if (!partners.some((p) => p.id === partnerId)) return { ok: false, error: "提携先が見つかりません" };
    if (list.length === 0 || list.length > 120) return { ok: false, error: "登録するシフトは1〜120件にしてください" };
    const work = db.shifts.filter((x) => x.partnerId === partnerId);
    const add: Shift[] = [];
    for (const x of list) { const e = validateShift(x, [...work, ...add]); if (e) return { ok: false, error: e }; add.push({ id: nid("sh"), partnerId, date: x.date, start: x.start, end: x.end, note: x.note, createdAt: new Date().toISOString() }); }
    db.shifts.push(...add); return { ok: true, value: add.length };
  },
  async deleteShift(id, partnerId) {
    const x = db.shifts.find((s) => s.id === id && !s.deleted);
    if (!x || (partnerId && x.partnerId !== partnerId)) return { ok: false, error: "シフトが見つかりません" };
    x.deleted = true; return { ok: true, value: undefined };
  },
  async appointments(f) { return db.appointments.filter((a) => (!f?.ownerType || a.ownerType === f.ownerType) && (!f?.ownerId || a.ownerId === f.ownerId) && (!f?.from || a.date >= f.from) && (!f?.to || a.date <= f.to)).sort((a, b) => `${a.date}${a.start ?? ""}`.localeCompare(`${b.date}${b.start ?? ""}`)); },
  async appointment(id) { return db.appointments.find((a) => a.id === id); },
  async saveAppointment(i) {
    const e = validateAppointment(i); if (e) return { ok: false, error: e };
    if (i.ownerType === "partner" && !partners.some((p) => p.id === i.ownerId)) return { ok: false, error: "提携先が見つかりません" };
    const now = new Date().toISOString();
    const data = { ownerType: i.ownerType, ownerId: i.ownerType === "admin" ? "admin" : i.ownerId, kind: i.kind, title: i.title.trim(), date: i.date, start: i.start || undefined, end: i.end || undefined, place: i.place, customerId: i.customerId || undefined, note: i.note };
    if (i.id) {
      const a = db.appointments.find((x) => x.id === i.id); if (!a) return { ok: false, error: "予定が見つかりません" };
      Object.assign(a, data, { status: i.status ?? a.status, updatedAt: now }); return { ok: true, value: a };
    }
    const a: Appointment = { id: nid("ap"), ...data, status: "planned", createdAt: now, updatedAt: now };
    db.appointments.push(a); return { ok: true, value: a };
  },
  async bookService(i) {
    const prev = db.keys.get(i.requestKey);
    if (prev) return { ok: true, value: db.orders.find((o) => o.id === prev)! }; // 二重送信は同じ申込を返す
    const item = items.find((x) => x.id === i.itemId);
    const c = customers.find((x) => x.id === i.customerId);
    if (!c || !c.branches.includes(i.branchName)) return { ok: false, error: "店舗が正しくありません" };
    if (!i.vehicle.trim()) return { ok: false, error: "車種を入力してください" };
    const d = decideBooking({ item, date: i.date, start: i.start, today: i.today, nowMin: i.nowMin, shifts: db.shifts, busy: busyOf(db.orders, db.appointments), settings: db.booking });
    if (!d.ok) return d;
    const res = createWithOriginal({ customerId: i.customerId, branchName: i.branchName, itemId: i.itemId, vehicle: i.vehicle.trim(), plate: i.plate, date: i.date, note: i.note, meta: i.meta },
      { startTime: i.start, endTime: d.value.end, place: `${c.name} ${i.branchName}`, bookedAt: new Date().toISOString(), feeSnapshot: item!.partnerFee,
        ...(d.value.partnerId ? { partnerId: d.value.partnerId, assignment: "pending" as const, status: "pending_approval" as const } : {}) });
    if (!res.ok) return res;
    db.keys.set(i.requestKey, res.value.id);
    return res;
  },
  async assignService(orderId, partnerId, date, start, force) {
    const o = db.orders.find((x) => x.id === orderId);
    if (!o || o.kind !== "service" || ["delivered", "cancelled", "in_progress", "awaiting_receipt"].includes(o.status)) return { ok: false, error: "この案件は担当を変更できません" };
    if (!partners.some((p) => p.id === partnerId)) return { ok: false, error: "提携先が見つかりません" };
    const item = items.find((x) => x.id === o.lines[0].itemId)!;
    const dur = o.startTime && o.endTime ? toMin(o.endTime) - toMin(o.startTime) : workMinutesOf(item, db.booking);
    const r = checkAssign({ partnerId, date, start, durationMin: dur, orderId, shifts: db.shifts, orders: db.orders, appointments: db.appointments, settings: db.booking, force });
    if (!r.ok) return r;
    Object.assign(o, { partnerId, date, startTime: start, endTime: r.value.end, assignment: "pending", status: "pending_approval", feeSnapshot: o.feeSnapshot ?? item.partnerFee, place: o.place ?? `${customers.find((c) => c.id === o.customerId)?.name ?? ""} ${o.branchName}` });
    o.declinedBy = (o.declinedBy ?? []).filter((x) => x !== partnerId);
    return { ok: true, value: o };
  },
  async customers() { return customers; },
  async partners() { return partners; },
  async items(kind) { return items.filter((i) => !kind || i.kind === kind); },
  async priceRules() { return priceRules; },
};
export const repo: Repo = memoryRepo;
