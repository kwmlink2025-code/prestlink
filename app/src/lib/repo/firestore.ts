import "server-only";
import type { Firestore, Transaction, DocumentReference } from "firebase-admin/firestore";
import type { Repo, Result } from "./types";
import type { ChangeRequest, Banner, OrderOriginal, Attachment, Shift, Appointment, BookingSettings, Supplier, PurchaseOrder, AuditEntry, Statement, Invoice, Payment, Order, Customer, Partner, Item, PriceRule, Movement, OrderLine, WorkReport, Doc, DocSnapshot, SalesRecord, Payable, Photo, StockRow } from "../domain";
import { resolvePrice } from "../pricing";
import { linesHash } from "../hash";
import { totals } from "../order";
import { jstDate } from "../money";
import { candidates, ORDER_LIMIT_YEN, MAX_QTY } from "../purchase";
import { validateItem } from "../catalog";
import { eligiblePayables, summarizeStatement } from "../payout";
import { DEFAULT_BOOKING, busyOf, decideBooking, reassignCandidate, checkAssign, validateShift, validateBookingSettings, validateAppointment, workMinutesOf } from "../booking";
import { buildOriginal, validateRequest, attachmentHash, type RequestMeta } from "../request";
import { todayJST } from "../dates";
import { validateBanner, forAudit, MAX_BANNERS } from "../banner";
import { toMin } from "../dates";
import { planChange, applyChange, checkDecision } from "../change";
import { ISSUER, eligibleOrders, linesFor, summarize, dueDateOf, allocate, balanceOf } from "../billing";

const ok = <T,>(value: T): Result<T> => ({ ok: true, value });
const fail = (error: string): Result<never> => ({ ok: false, error });
const validImg = (u: string) => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(u) && u.length < 600_000;
const nowIso = () => new Date().toISOString();

/**
 * Firestore実装。データは tenants/{tenantId}/… に配置(マルチテナント)。
 * 二重処理防止: 決定的ドキュメントID + トランザクション。
 * Admin SDKはRulesをバイパスするため、権限はアプリ層(requireArea/PDF認可)で必ず検証する。
 */
export function createFirestoreRepo(db: Firestore, tenantId: string): Repo {
  const T = db.collection("tenants").doc(tenantId);
  const col = (n: string) => T.collection(n);

  // ---- マスター(30秒キャッシュ) ----
  let cache: { at: number; customers: Customer[]; partners: Partner[]; items: Item[]; rules: PriceRule[] } | undefined;
  const audit = (tx: Transaction, e: Omit<AuditEntry, "id" | "at">) => { const ref = col("auditLogs").doc(); tx.set(ref, { ...e, id: ref.id, at: nowIso() }); };
  async function masters() {
    if (cache && Date.now() - cache.at < 30_000) return cache;
    const [c, p, i, r] = await Promise.all(["customers", "partners", "items", "priceRules"].map((n) => col(n).get()));
    const fresh = { at: Date.now(), customers: c.docs.map((d) => d.data() as Customer), partners: p.docs.map((d) => d.data() as Partner), items: i.docs.map((d) => d.data() as Item), rules: r.docs.map((d) => d.data() as PriceRule) };
    if (fresh.items.length > 0) cache = fresh; // 空(未シード)はキャッシュしない
    return fresh;
  }
  async function nextSeq(tx: Transaction, key: string): Promise<number> {
    const ref = col("counters").doc(key);
    const n = ((await tx.get(ref)).data()?.n ?? 0) + 1;
    tx.set(ref, { n });
    return n;
  }
  /** 受注の連番。同じ番号の受注が既にあれば(シード済みの受注など)飛ばして、既存の受注を上書きしない。 */
  async function nextOrderSeq(tx: Transaction, key: "service" | "product"): Promise<number> {
    const base = key === "service" ? 1000 : 2000;
    const ref = col("counters").doc(key);
    let n = ((await tx.get(ref)).data()?.n ?? 0) + 1;
    while ((await tx.get(orderRef(String(base + n)))).exists) n++;
    tx.set(ref, { n });
    return n;
  }
  const lineOf = (m: Awaited<ReturnType<typeof masters>>, itemId: string, qty: number, o: { customerId: string; branchName: string; date: string }): OrderLine => {
    const item = m.items.find((i) => i.id === itemId)!;
    const price = resolvePrice(item, m.rules, { customerId: o.customerId, branchId: o.branchName, date: o.date });
    return { itemId, qty, deliveredQty: 0, unitPrice: price.unitPrice, listPrice: item.listPrice, appliedRule: price.ruleId, taxRate: item.taxRate };
  };
  type SvcIn = { customerId: string; branchName: string; itemId: string; vehicle: string; plate: string; date: string; note?: string; meta?: RequestMeta };
  type M = Awaited<ReturnType<typeof masters>>;
  /** 施工依頼の受注と依頼原本・添付を組み立てる(検証つき)。保存は stageService で、同じトランザクション内に行う。 */
  function prepareService(m: M, c: Customer, i: SvcIn, id: string, extra: Partial<Order>): Result<{ order: Order; original: OrderOriginal; atts: Attachment[] }> {
    if (!c.branches.includes(i.branchName)) return fail("店舗が正しくありません");
    const meta: RequestMeta = i.meta ?? { request: { requesterName: "（未記録）", optionItemIds: [] }, channel: "app", enteredBy: { role: "customer", userId: "unknown", name: "（未記録）" } };
    const err = validateRequest({ menuId: i.itemId, vehicle: i.vehicle, plate: i.plate, note: i.note, requesterName: meta.request.requesterName, vin: meta.request.vin, placeNote: meta.request.placeNote, desiredDeadline: meta.request.desiredDeadline, optionItemIds: meta.request.optionItemIds, attachments: meta.attachments ?? [], contactedAt: meta.request.contactedAt, sourceNote: meta.request.sourceNote }, { today: todayJST(), serviceIds: m.items.filter((x) => x.kind === "service").map((x) => x.id) });
    if (err) return fail(err);
    const now = nowIso();
    const ctx = { customerId: i.customerId, branchName: i.branchName, date: i.date };
    const o: Order = {
      id, no: `${c.code}-2026-${id.padStart(5, "0")}`, kind: "service", customerId: i.customerId, branchName: i.branchName, channel: meta.channel, status: "new",
      assignment: "none", invoiced: false, paid: false, vehicle: i.vehicle.trim(), plate: i.plate, date: i.date, note: i.note,
      lines: [i.itemId, ...meta.request.optionItemIds].map((x) => lineOf(m, x, 1, ctx)), seq: Date.now(), ...extra,
      request: meta.request, enteredBy: meta.enteredBy, receivedAt: now,
      confirmation: meta.channel === "app" ? { state: "confirmed", at: now, by: meta.enteredBy.userId } : { state: "pending" },
    };
    const atts: Attachment[] = (meta.attachments ?? []).map((a, n) => ({ id: `${id}-${n + 1}`, orderId: id, name: a.name.trim(), dataUrl: a.dataUrl, hash: attachmentHash(a.dataUrl), at: now }));
    return ok({ order: o, original: buildOriginal({ order: o, customer: c, items: m.items, rules: m.rules, menuId: i.itemId, meta, attachments: atts }), atts });
  }
  /** create() は同じIDが既にあると失敗する → 原本・添付は一度作ったら上書きできない */
  function stageService(tx: Transaction, p: { order: Order; original: OrderOriginal; atts: Attachment[] }) {
    tx.set(orderRef(p.order.id), p.order);
    tx.create(col("orderOriginals").doc(p.order.id), p.original);
    p.atts.forEach((a) => tx.create(col("orderAttachments").doc(a.id), a));
  }
  const balRef = (itemId: string) => col("inventory").doc(itemId);
  const getBal = async (tx: Transaction, itemId: string) => ((await tx.get(balRef(itemId))).data()?.onHand ?? 0) as number;
  function addMovement(tx: Transaction, m: Omit<Movement, "id">, balance: number) {
    const ref = col("movements").doc();
    tx.set(ref, { ...m, id: ref.id });
    tx.set(balRef(m.itemId), { onHand: balance + m.qty });
  }
  const orderRef = (id: string) => col("orders").doc(id);
  const asOrder = (d: FirebaseFirestore.DocumentSnapshot) => d.data() as Order | undefined;
  const reservedFrom = (orders: Order[], itemId: string) =>
    orders.filter((o) => o.kind === "product" && o.status !== "cancelled" && o.status !== "delivered").flatMap((o) => o.lines).filter((l) => l.itemId === itemId).reduce((s, l) => s + (l.qty - l.deliveredQty), 0);
  const myOrder = (o: Order | undefined, partnerId: string) => (o && o.kind === "service" && o.partnerId === partnerId && o.assignment === "approved" ? o : undefined);

  async function buildSnapshot(o: Order, no: string, receiverName: string, sig?: { dataUrl: string; signedAt: string }): Promise<DocSnapshot> {
    const m = await masters();
    const c = m.customers.find((x) => x.id === o.customerId)!;
    const t = totals(o);
    return {
      no, issuerName: "KWM LINK デモ事業者", customerName: c.name, branchName: o.branchName, deliveredOn: jstDate(nowIso()),
      vehicle: o.vehicle, plate: o.plate, showAmounts: c.showAmountsOnNote,
      lines: o.lines.map((l) => { const it = m.items.find((i) => i.id === l.itemId)!; return { name: it.name, qty: l.qty, unit: it.unit, unitPrice: l.unitPrice, taxRate: l.taxRate }; }),
      net: t.net, tax: t.tax, gross: t.gross, partnerName: m.partners.find((p) => p.id === o.partnerId)?.name,
      receiverName, signatureDataUrl: sig?.dataUrl, signedAt: sig?.signedAt,
    };
  }

  // ---- 予定・予約の共通処理 ----
  const settingsRef = () => col("settings").doc("booking");
  const readSettings = async (tx?: Transaction): Promise<BookingSettings> => ({ ...DEFAULT_BOOKING, ...((tx ? await tx.get(settingsRef()) : await settingsRef().get()).data() ?? {}) });
  /** その日の予約判定に必要なデータ(トランザクション内で読む) */
  async function dayData(tx: Transaction, date: string) {
    const [os, ss, as, settings] = await Promise.all([
      tx.get(col("orders").where("date", "==", date)), tx.get(col("shifts").where("date", "==", date)), tx.get(col("appointments").where("date", "==", date)), readSettings(tx),
    ]);
    return { orders: os.docs.map((d) => d.data() as Order), shifts: ss.docs.map((d) => d.data() as Shift).filter((x) => !x.deleted), appointments: as.docs.map((d) => d.data() as Appointment), settings };
  }

  const repo: Repo = {
    tenant: () => ({ name: "KWM LINK デモ事業者", appName: "PrestLink" }),
    async orders(f) {
      const snap = await col("orders").get();
      return snap.docs.map((d) => d.data() as Order).filter((o) => (!f?.customerId || o.customerId === f.customerId) && (!f?.partnerId || o.partnerId === f.partnerId) && (!f?.kind || o.kind === f.kind)).sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0));
    },
    async order(id) { return asOrder(await orderRef(id).get()); },
    async respondAssignment(id, res) {
      await db.runTransaction(async (tx) => {
        const o = asOrder(await tx.get(orderRef(id)));
        if (!o || o.assignment !== "pending") return; // 冪等
        if (res === "approved") { tx.update(orderRef(id), { assignment: "approved", status: "confirmed" }); return; }
        const declinedBy = [...new Set([...(o.declinedBy ?? []), o.partnerId!])];
        const day = o.date ? await dayData(tx, o.date) : undefined;
        const next = day ? reassignCandidate({ ...o, declinedBy }, day.shifts, day.orders, day.appointments, day.settings) : undefined;
        tx.update(orderRef(id), next ? { declinedBy, partnerId: next, assignment: "pending", status: "pending_approval" } : { declinedBy, assignment: "none", partnerId: null, status: "scheduling" });
      });
    },
    async advance(id, status) {
      await db.runTransaction(async (tx) => {
        const o = asOrder(await tx.get(orderRef(id)));
        if (o && status === "delivered" && o.changePending) return; // 承認待ちの変更があるうちは納品完了にしない
        if (o && !(o.kind === "product" && status === "delivered")) tx.update(orderRef(id), { status });
      });
    },
    async createServiceOrder(i) {
      const m = await masters();
      const c = m.customers.find((x) => x.id === i.customerId);
      if (!c) return fail("取引先が不正です");
      return db.runTransaction(async (tx) => {
        const n = await nextOrderSeq(tx, "service");
        const p = prepareService(m, c, i, String(1000 + n), {});
        if (!p.ok) return p;
        stageService(tx, p.value);
        return ok(p.value.order);
      });
    },
    async original(orderId) { return (await col("orderOriginals").doc(orderId).get()).data() as OrderOriginal | undefined; },
    async attachments(orderId) { return (await col("orderAttachments").where("orderId", "==", orderId).get()).docs.map((d) => d.data() as Attachment).sort((a, b) => a.id.localeCompare(b.id)); },
    async confirmRequest(orderId, customerId, res, by, note) {
      return db.runTransaction(async (tx) => {
        const o = asOrder(await tx.get(orderRef(orderId)));
        if (!o || o.customerId !== customerId || !o.confirmation) return fail("依頼が見つかりません");
        if (o.confirmation.state === res) return ok(undefined); // 冪等
        if (o.confirmation.state === "confirmed") return fail("すでに確認済みです");
        if (res === "disputed" && !note?.trim()) return fail("相違している内容を入力してください");
        const next = { state: res, at: nowIso(), by, note: note?.trim() || undefined };
        tx.update(orderRef(orderId), { confirmation: next });
        audit(tx, { actor: by, action: `order.request.${res}`, target: orderId, before: o.confirmation, after: next });
        return ok(undefined);
      });
    },
    async changes(orderId) { return (await col("orderChanges").where("orderId", "==", orderId).get()).docs.map((d) => d.data() as ChangeRequest).sort((a, b) => a.seq - b.seq); },
    async pendingChanges(f) { return (await col("orderChanges").where("status", "==", "pending").get()).docs.map((d) => d.data() as ChangeRequest).filter((c) => !f?.customerId || c.customerId === f.customerId).sort((a, b) => a.requestedAt.localeCompare(b.requestedAt)); },
    async requestChange(i) {
      const m = await masters();
      if (!/^[A-Za-z0-9-]{8,64}$/.test(i.requestKey)) return fail("リクエストが不正です");
      return db.runTransaction(async (tx) => {
        const keyRef = col("requestKeys").doc(`chg_${i.requestKey}`);
        const [prev, os] = await Promise.all([tx.get(keyRef), tx.get(orderRef(i.orderId))]);
        if (prev.exists) { const c = await tx.get(col("orderChanges").doc(prev.data()!.changeId)); if (c.exists) return ok(c.data() as ChangeRequest); } // 二重送信
        const o = asOrder(os);
        if (!o || (i.customerId && o.customerId !== i.customerId)) return fail("依頼が見つかりません");
        const plan = planChange(o, i.patch, i.reason, { today: i.today, role: i.by.role, nameOf: (id) => m.items.find((x) => x.id === id)?.name ?? id });
        if ("error" in plan) return fail(plan.error);
        const now = nowIso();
        const seq = (o.changeSeq ?? 0) + 1;
        const cr: ChangeRequest = { id: `${o.id}-c${seq}`, orderId: o.id, orderNo: o.no, customerId: o.customerId, seq, status: "pending", requestedBy: i.by, requestedAt: now, reason: i.reason.trim(), patch: i.patch, changes: plan.changes, needsApproval: plan.needsApproval, baseRevision: o.revision ?? 0 };
        const next: Order = { ...o, changeSeq: seq };
        if (!plan.needsApproval) {
          applyChange(next, cr);
          Object.assign(cr, { status: "approved", auto: true, appliedRevision: next.revision, decidedBy: i.by, decidedAt: now });
        } else next.changePending = true;
        tx.set(orderRef(o.id), next);
        tx.create(col("orderChanges").doc(cr.id), JSON.parse(JSON.stringify(cr)));
        tx.set(keyRef, { changeId: cr.id, at: now });
        audit(tx, { actor: i.by.name, action: cr.auto ? "order.change.applied" : "order.change.requested", target: o.id, after: { id: cr.id, changes: cr.changes }, reason: cr.reason });
        return ok(cr);
      });
    },
    async decideChange(i) {
      return db.runTransaction(async (tx) => {
        const [cs, os] = await Promise.all([tx.get(col("orderChanges").doc(i.id)), tx.get(orderRef(i.orderId))]);
        const cr = cs.data() as ChangeRequest | undefined;
        const o = asOrder(os);
        if (!cr || !o || cr.orderId !== i.orderId || (i.customerId && cr.customerId !== i.customerId)) return fail("申請が見つかりません");
        const want = i.decision === "approve" ? "approved" : i.decision === "reject" ? "rejected" : "withdrawn";
        if (cr.status === want) return ok(cr); // 冪等
        const e = checkDecision(cr, o, i.by, i.decision, i.note);
        if (e) return fail(e);
        const now = nowIso();
        const next: Order = { ...o, changePending: false };
        const done: ChangeRequest = { ...cr, status: want, decidedBy: i.by, decidedAt: now, decisionNote: i.note?.trim() || undefined };
        if (i.decision === "approve") { applyChange(next, cr); done.appliedRevision = next.revision; }
        tx.set(orderRef(o.id), next);
        tx.set(col("orderChanges").doc(cr.id), JSON.parse(JSON.stringify(done)));
        audit(tx, { actor: i.by.name, action: `order.change.${want}`, target: o.id, after: { id: cr.id }, reason: i.note?.trim() });
        return ok(done);
      });
    },
    async placeProductOrder(i) {
      const m = await masters();
      const want = new Map<string, number>();
      for (const l of i.lines) {
        const item = m.items.find((x) => x.id === l.itemId);
        if (!item || item.kind !== "product") return fail("商品が不正です");
        if (!Number.isInteger(l.qty) || l.qty <= 0 || l.qty > 9999) return fail("数量が不正です");
        want.set(l.itemId, (want.get(l.itemId) ?? 0) + l.qty);
      }
      if (want.size === 0) return fail("商品を1つ以上選んでください");
      if (!/^[A-Za-z0-9-]{8,64}$/.test(i.requestKey)) return fail("リクエストが不正です");
      const c = m.customers.find((x) => x.id === i.customerId)!;
      return db.runTransaction(async (tx) => {
        const keyRef = col("requestKeys").doc(i.requestKey);
        const prev = await tx.get(keyRef);
        if (prev.exists) return ok(asOrder(await tx.get(orderRef(prev.data()!.orderId)))!); // 二重送信
        const n = await nextOrderSeq(tx, "product");
        const id = String(2000 + n);
        const base = { customerId: i.customerId, branchName: i.branchName, date: i.date };
        const o: Order = {
          id, no: `${c.code}-2026-${id.padStart(5, "0")}`, kind: "product", customerId: i.customerId, branchName: i.branchName, channel: i.channel ?? "app", status: "new",
          assignment: "none", invoiced: false, paid: false, date: i.date, deliveryMethod: i.deliveryMethod, note: i.note, lines: [...want].map(([itemId, qty]) => lineOf(m, itemId, qty, base)), seq: Date.now(),
        };
        tx.set(orderRef(id), o);
        tx.set(keyRef, { orderId: id, at: nowIso() });
        return ok(o);
      });
    },
    async deliver(orderId) {
      const m = await masters();
      return db.runTransaction(async (tx) => {
        const o = asOrder(await tx.get(orderRef(orderId)));
        if (!o || o.kind !== "product") return fail("注文が見つかりません");
        if (o.status === "delivered") return ok(undefined);
        if (o.status === "cancelled") return fail("キャンセル済みです");
        if (o.changePending) return fail("承認待ちの変更申請があります。先に処理してください");
        const bal = new Map<string, number>();
        for (const l of o.lines) bal.set(l.itemId, await getBal(tx, l.itemId));
        for (const l of o.lines) {
          const rest = l.qty - l.deliveredQty;
          if (rest > bal.get(l.itemId)!) return fail(`在庫不足: ${m.items.find((x) => x.id === l.itemId)!.name}（在庫${bal.get(l.itemId)}、必要${rest}）`);
        }
        const lines = o.lines.map((l) => {
          const rest = l.qty - l.deliveredQty;
          if (rest > 0) { addMovement(tx, { itemId: l.itemId, type: "sale_out", qty: -rest, refType: "order", refId: o.id, reason: `納品 ${o.no}`, at: nowIso() }, bal.get(l.itemId)!); bal.set(l.itemId, bal.get(l.itemId)! - rest); }
          return { ...l, deliveredQty: l.qty };
        });
        const deliveredAt = nowIso();
        tx.update(orderRef(orderId), { lines, status: "delivered", deliveredAt });
        { const t = totals({ lines }); tx.set(col("sales").doc(orderId), { orderId, basisDate: jstDate(deliveredAt), net: t.net, tax: t.tax }); }
        return ok(undefined);
      });
    },
    async stock() {
      const m = await masters();
      const [bals, orders] = await Promise.all([col("inventory").get(), repo.orders({ kind: "product" })]);
      const bm = new Map(bals.docs.map((d) => [d.id, d.data().onHand as number]));
      return m.items.filter((i) => i.kind === "product").map((item): StockRow => {
        const onHand = bm.get(item.id) ?? 0, reserved = reservedFrom(orders, item.id);
        return { item, onHand, reserved, available: onHand - reserved };
      });
    },
    async movements(itemId) {
      const snap = await col("movements").orderBy("at", "desc").limit(200).get();
      return snap.docs.map((d) => d.data() as Movement).filter((x) => !itemId || x.itemId === itemId);
    },
    async receiveStock(itemId, qty, reason, type = "purchase_in") {
      const m = await masters();
      if (!m.items.find((i) => i.id === itemId && i.kind === "product")) return fail("商品が不正です");
      if (!Number.isInteger(qty) || qty <= 0) return fail("数量が不正です");
      await db.runTransaction(async (tx) => { addMovement(tx, { itemId, type, qty, reason: reason || "入庫", at: nowIso() }, await getBal(tx, itemId)); });
      return ok(undefined);
    },
    async stocktake(itemId, actual, reason) {
      if (!reason.trim()) return fail("差異の理由は必須です");
      if (!Number.isInteger(actual) || actual < 0) return fail("実在庫が不正です");
      return db.runTransaction(async (tx) => {
        const cur = await getBal(tx, itemId);
        const diff = actual - cur;
        if (diff !== 0) addMovement(tx, { itemId, type: "stocktake_adj", qty: diff, reason: `棚卸: ${reason}`, at: nowIso() }, cur);
        return ok(diff);
      });
    },
    async startWork(orderId, partnerId) {
      return db.runTransaction(async (tx) => {
        const o = myOrder(asOrder(await tx.get(orderRef(orderId))), partnerId);
        if (!o) return fail("依頼が見つかりません");
        if (o.status === "in_progress") return ok(undefined);
        if (o.status !== "confirmed") return fail("施工確定済みの依頼のみ開始できます");
        tx.update(orderRef(orderId), { status: "in_progress" });
        tx.set(col("reports").doc(orderId), { orderId, partnerId, startedAt: nowIso(), materials: [], photoCount: { before: 0, after: 0 } });
        return ok(undefined);
      });
    },
    async report(orderId) {
      const d = await col("reports").doc(orderId).get();
      if (!d.exists) return undefined;
      const photos = await col("reports").doc(orderId).collection("photos").get();
      const ph = photos.docs.map((x) => x.data() as Photo & { kind: "before" | "after"; idx: number }).sort((a, b) => a.idx - b.idx);
      const r = d.data() as WorkReport;
      return { ...r, before: ph.filter((p) => p.kind === "before"), after: ph.filter((p) => p.kind === "after") };
    },
    async submitReport(orderId, partnerId, input) {
      const m = await masters();
      if (input.before.length < 1 || input.after.length < 1) return fail("施工前と施工後の写真を1枚以上登録してください");
      if (![...input.before, ...input.after].every((p) => validImg(p.dataUrl))) return fail("写真の形式またはサイズが不正です");
      const mats = input.materials.filter((x) => x.qty > 0);
      return db.runTransaction(async (tx) => {
        const o = myOrder(asOrder(await tx.get(orderRef(orderId))), partnerId);
        const rref = col("reports").doc(orderId);
        const r = await tx.get(rref);
        if (!o || !r.exists) return fail("作業が開始されていません");
        if (o.status === "awaiting_receipt") return ok(undefined);
        if (o.status !== "in_progress") return fail("報告できる状態ではありません");
        const std = new Map((m.items.find((i) => i.id === o.lines[0].itemId)?.stdMaterials ?? []).map((x) => [x.itemId, x.qty]));
        const bal = new Map<string, number>();
        for (const x of mats) {
          if (!Number.isInteger(x.qty) || x.qty > 999 || !m.items.find((i) => i.id === x.itemId && i.kind === "product")) return fail("使用材料が不正です");
          bal.set(x.itemId, await getBal(tx, x.itemId));
          if (x.qty > bal.get(x.itemId)!) return fail(`在庫不足: ${m.items.find((i) => i.id === x.itemId)!.name}（在庫${bal.get(x.itemId)}）。管理者に連絡してください`);
        }
        for (const x of mats) addMovement(tx, { itemId: x.itemId, type: "work_use", qty: -x.qty, refType: "order", refId: o.id, reason: `施工使用 ${o.no}`, at: nowIso() }, bal.get(x.itemId)!);
        (["before", "after"] as const).forEach((kind) => input[kind].forEach((p, idx) => tx.set(rref.collection("photos").doc(`${kind}_${idx}`), { ...p, kind, idx })));
        tx.update(rref, { materials: mats.map((x) => ({ ...x, std: std.get(x.itemId) ?? 0 })), additionalWork: input.additionalWork ?? null, issues: input.issues ?? null, note: input.note ?? null, completedAt: nowIso(), photoCount: { before: input.before.length, after: input.after.length } });
        tx.update(orderRef(orderId), { status: "awaiting_receipt" });
        return ok(undefined);
      });
    },
    async signAndDeliver(orderId, partnerId, input) {
      const m = await masters();
      if (!input.receiverName.trim()) return fail("受領者名を入力してください");
      if (!validImg(input.signatureDataUrl)) return fail("サインを入力してください");
      const docRef = col("docs").doc(`dn_${orderId}`); // 決定的ID = 二重発行防止
      return db.runTransaction(async (tx) => {
        const o = myOrder(asOrder(await tx.get(orderRef(orderId))), partnerId);
        if (!o) return fail("依頼が見つかりません");
        const existing = await tx.get(docRef);
        if (existing.exists) return ok(existing.data() as Doc);
        if (o.changePending) return fail("承認待ちの変更申請があります。納品書は、承認または却下のあとに発行できます");
        if (o.status !== "awaiting_receipt") return fail("施工完了報告後にサインできます");
        const c = m.customers.find((x) => x.id === o.customerId)!;
        const seq = await nextSeq(tx, `dn-${c.code}-${new Date().getFullYear()}`);
        const no = `DN-${c.code}-${new Date().getFullYear()}-${String(seq).padStart(4, "0")}`;
        const signedAt = nowIso();
        const sig = { dataUrl: input.signatureDataUrl, receiverName: input.receiverName.trim(), signedAt, linesHash: linesHash(o.lines) };
        const doc: Doc = { id: `dn_${orderId}`, orderId, customerId: o.customerId, type: "delivery_note", no, sends: [], versions: [{ version: 1, issuedAt: signedAt, reason: "初回発行", snapshot: await buildSnapshot(o, no, sig.receiverName, { dataUrl: sig.dataUrl, signedAt }) }] };
        tx.set(docRef, doc);
        tx.set(col("reports").doc(orderId), { orderId, partnerId, signature: sig }, { merge: true }); // 報告なしの案件でも動作
        tx.update(orderRef(orderId), { status: "delivered", deliveredAt: signedAt });
        const t = totals(o);
        tx.set(col("sales").doc(orderId), { orderId, basisDate: jstDate(signedAt), net: t.net, tax: t.tax }); // 売上計上=納品完了時
        const pt = m.partners.find((p) => p.id === partnerId)!;
        if (o.feeSnapshot != null) tx.set(col("payables").doc(orderId), { orderId, orderNo: o.no, deliveredOn: jstDate(signedAt), partnerId, amountNet: o.feeSnapshot, invoiceRegistered: pt.invoiceRegistered, status: "confirmed" });
        return ok(doc);
      });
    },
    async docs(f) {
      const snap = await col("docs").get();
      return snap.docs.map((d) => d.data() as Doc).filter((d) => (!f?.customerId || d.customerId === f.customerId) && (!f?.orderId || d.orderId === f.orderId));
    },
    async doc(id) { return (await col("docs").doc(id).get()).data() as Doc | undefined; },
    async reissue(docId, reason) {
      if (!reason.trim()) return fail("訂正理由は必須です");
      return db.runTransaction(async (tx) => {
        const ref = col("docs").doc(docId);
        const d = (await tx.get(ref)).data() as Doc | undefined;
        if (!d) return fail("書類が見つかりません");
        const o = asOrder(await tx.get(orderRef(d.orderId)))!;
        const sig = (await tx.get(col("reports").doc(d.orderId))).data()?.signature as WorkReport["signature"];
        const prev = d.versions[d.versions.length - 1];
        const stale = sig && sig.linesHash !== linesHash(o.lines); // 明細変更後はサインを流用しない
        const snap = await buildSnapshot(o, d.no, prev.snapshot.receiverName, stale ? undefined : sig && { dataUrl: sig.dataUrl, signedAt: sig.signedAt });
        const versions = d.versions.map((v) => (v.version === prev.version ? { ...v, voided: true } : v));
        versions.push({ version: prev.version + 1, issuedAt: nowIso(), reason, snapshot: { ...snap, deliveredOn: prev.snapshot.deliveredOn } });
        tx.update(ref, { versions });
        return ok({ ...d, versions });
      });
    },
    async recordSend(docId, to) {
      return db.runTransaction(async (tx) => {
        const ref = col("docs").doc(docId);
        const d = (await tx.get(ref)).data() as Doc | undefined;
        if (!d) return fail("書類が見つかりません");
        tx.update(ref, { sends: [...d.sends, { at: nowIso(), to, mode: "dry-run", version: d.versions.length }] }); // 実送信はしない
        return ok(undefined);
      });
    },
    async sales() { return (await col("sales").get()).docs.map((d) => d.data() as SalesRecord); },
    async payables(partnerId) { return (await col("payables").get()).docs.map((d) => d.data() as Payable).filter((p) => !partnerId || p.partnerId === partnerId); },
    async billable(cutoff) {
      const [m, orders] = await Promise.all([masters(), repo.orders()]);
      return m.customers.map((c) => { const os = eligibleOrders(orders, c.id, cutoff); return { customerId: c.id, customerName: c.name, count: os.length, net: os.reduce((s, o) => s + totals(o).net, 0) }; }).filter((x) => x.count > 0);
    },
    async createInvoiceDraft(customerId, cutoff) {
      const m = await masters();
      const c = m.customers.find((x) => x.id === customerId);
      if (!c) return fail("取引先が不正です");
      const cands = eligibleOrders(await repo.orders({ customerId }), customerId, cutoff);
      if (cands.length === 0) return fail("請求対象がありません");
      return db.runTransaction(async (tx) => {
        const fresh: Order[] = [];
        for (const o of cands) {
          const cur = asOrder(await tx.get(orderRef(o.id)));
          const claim = await tx.get(col("invoiceClaims").doc(o.id)); // 1注文=1請求(決定的ID)
          if (cur && !cur.invoiced && !claim.exists) fresh.push(cur);
        }
        if (fresh.length === 0) return fail("請求対象がありません（既に請求済みです）");
        const lines = linesFor(fresh, m.items), sum = summarize(lines);
        const ref = col("invoices").doc();
        const inv: Invoice = { id: ref.id, customerId, customerName: c.name, status: "draft", periodEnd: cutoff, dueDate: dueDateOf(cutoff), lines, ...sum, paid: 0, registrationNo: ISSUER.registrationNo, createdAt: nowIso() };
        tx.set(ref, inv);
        fresh.forEach((o) => { tx.set(col("invoiceClaims").doc(o.id), { invoiceId: ref.id }); tx.update(orderRef(o.id), { invoiced: true }); });
        return ok(inv);
      });
    },
    async issueInvoice(id) {
      return db.runTransaction(async (tx) => {
        const ref = col("invoices").doc(id);
        const inv = (await tx.get(ref)).data() as Invoice | undefined;
        if (!inv) return fail("請求書が見つかりません");
        if (inv.status === "issued") return ok(inv);
        if (inv.status !== "draft") return fail("発行できない状態です");
        const m = await masters();
        const c = m.customers.find((x) => x.id === inv.customerId)!;
        const seq = await nextSeq(tx, `iv-${c.code}-${inv.periodEnd.slice(0, 4)}`);
        const done: Invoice = { ...inv, no: `IV-${c.code}-${inv.periodEnd.slice(0, 4)}-${String(seq).padStart(4, "0")}`, status: "issued", issuedAt: nowIso() };
        tx.set(ref, done);
        return ok(done);
      });
    },
    async voidInvoice(id, reason) {
      if (!reason.trim()) return fail("取消理由は必須です");
      return db.runTransaction(async (tx) => {
        const ref = col("invoices").doc(id);
        const inv = (await tx.get(ref)).data() as Invoice | undefined;
        if (!inv || inv.status === "void") return fail("請求書が見つかりません");
        if (inv.paid > 0) return fail("入金済みの請求書は取り消せません（返金・訂正の手続きが必要です）");
        tx.update(ref, { status: "void", voidReason: reason });
        inv.lines.forEach((l) => { tx.delete(col("invoiceClaims").doc(l.orderId)); tx.update(orderRef(l.orderId), { invoiced: false }); });
        return ok(undefined);
      });
    },
    async invoices(f) {
      const snap = await col("invoices").get();
      return snap.docs.map((d) => d.data() as Invoice).filter((i) => !f?.customerId || i.customerId === f.customerId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async invoice(id) { return (await col("invoices").doc(id).get()).data() as Invoice | undefined; },
    async recordPayment(i) {
      if (!/^[A-Za-z0-9-]{8,64}$/.test(i.requestKey)) return fail("リクエストが不正です");
      if (!Number.isInteger(i.amount) || i.amount <= 0 || i.amount > 1_000_000_000) return fail("入金額が不正です");
      if (!Number.isInteger(i.fee) || i.fee < 0 || i.fee > i.amount) return fail("振込手数料が不正です");
      if (!(await masters()).customers.find((c) => c.id === i.customerId)) return fail("取引先が不正です");
      return db.runTransaction(async (tx) => {
        const pref = col("payments").doc(i.requestKey); // 決定的ID = 二重登録防止
        const prev = await tx.get(pref);
        if (prev.exists) return ok(prev.data() as Payment);
        const snap = await tx.get(col("invoices").where("customerId", "==", i.customerId));
        const open = snap.docs.map((d) => d.data() as Invoice).filter((x) => x.status === "issued" && balanceOf(x) > 0);
        const { allocations, unallocated } = allocate(i.amount + i.fee, open);
        const p: Payment = { id: i.requestKey, customerId: i.customerId, amount: i.amount, fee: i.fee, date: i.date, method: i.method, requestKey: i.requestKey, allocations, unallocated, createdAt: nowIso() };
        allocations.forEach((a) => tx.update(col("invoices").doc(a.invoiceId), { paid: open.find((x) => x.id === a.invoiceId)!.paid + a.amount }));
        tx.set(pref, p);
        return ok(p);
      });
    },
    async payments(customerId) {
      const snap = await col("payments").get();
      return snap.docs.map((d) => d.data() as Payment).filter((p) => !customerId || p.customerId === customerId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async payoutsDue(cutoff) {
      const [m, all, claims] = await Promise.all([masters(), col("payables").get().then((x) => x.docs.map((d) => d.data() as Payable)), col("payableClaims").get()]);
      const claimed = new Set(claims.docs.map((d) => d.id));
      return m.partners.map((pt) => { const ps = eligiblePayables(all, pt.id, cutoff, claimed); return { partnerId: pt.id, partnerName: pt.name, count: ps.length, net: ps.reduce((s, x) => s + x.amountNet, 0) }; }).filter((x) => x.count > 0);
    },
    async createStatement(partnerId, cutoff) {
      const m = await masters();
      const pt = m.partners.find((x) => x.id === partnerId);
      if (!pt) return fail("提携先が不正です");
      const cands = (await col("payables").get()).docs.map((d) => d.data() as Payable).filter((p) => p.partnerId === partnerId && p.status === "confirmed" && p.deliveredOn <= cutoff);
      return db.runTransaction(async (tx) => {
        const fresh: Payable[] = [];
        for (const p of cands) {
          const claim = await tx.get(col("payableClaims").doc(p.orderId)); // 1件の委託費=1明細書(決定的ID)
          if (!claim.exists) fresh.push(p);
        }
        if (fresh.length === 0) return fail("精算対象がありません");
        const items = fresh.map((x) => ({ orderId: x.orderId, orderNo: x.orderNo, deliveredOn: x.deliveredOn, amountNet: x.amountNet }));
        const ref = col("statements").doc();
        const st: Statement = { id: ref.id, partnerId, partnerName: pt.name, status: "draft", periodEnd: cutoff, items, ...summarizeStatement(items, pt.invoiceRegistered), invoiceRegistered: pt.invoiceRegistered, registrationNo: pt.invoiceNo, createdAt: nowIso() };
        tx.set(ref, st);
        fresh.forEach((x) => { tx.set(col("payableClaims").doc(x.orderId), { statementId: ref.id }); tx.update(col("payables").doc(x.orderId), { statementId: ref.id }); });
        return ok(st);
      });
    },
    async issueStatement(id) {
      return db.runTransaction(async (tx) => {
        const ref = col("statements").doc(id);
        const st = (await tx.get(ref)).data() as Statement | undefined;
        if (!st) return fail("支払明細書が見つかりません");
        if (st.status === "issued") return ok(st);
        if (st.status !== "draft") return fail("発行できない状態です");
        const seq = await nextSeq(tx, `ps-${st.partnerId}-${st.periodEnd.slice(0, 4)}`);
        const done: Statement = { ...st, no: `PS-${st.partnerId}-${st.periodEnd.slice(0, 4)}-${String(seq).padStart(4, "0")}`, status: "issued", issuedAt: nowIso() };
        tx.set(ref, done);
        return ok(done);
      });
    },
    async markStatementPaid(id, date) {
      return db.runTransaction(async (tx) => {
        const ref = col("statements").doc(id);
        const st = (await tx.get(ref)).data() as Statement | undefined;
        if (!st || (st.status !== "issued" && st.status !== "paid")) return fail("発行済みの支払明細書のみ支払済にできます");
        if (st.status === "paid") return ok(undefined);
        tx.update(ref, { status: "paid", paidAt: date });
        st.items.forEach((i) => tx.update(col("payables").doc(i.orderId), { status: "paid" }));
        return ok(undefined);
      });
    },
    async voidStatement(id, reason) {
      if (!reason.trim()) return fail("取消理由は必須です");
      return db.runTransaction(async (tx) => {
        const ref = col("statements").doc(id);
        const st = (await tx.get(ref)).data() as Statement | undefined;
        if (!st || st.status === "void" || st.status === "paid") return fail("取り消せません（支払済みは対象外）");
        tx.update(ref, { status: "void", voidReason: reason });
        st.items.forEach((i) => { tx.delete(col("payableClaims").doc(i.orderId)); tx.update(col("payables").doc(i.orderId), { statementId: null }); });
        return ok(undefined);
      });
    },
    async statements(f) {
      const snap = await col("statements").get();
      return snap.docs.map((d) => d.data() as Statement).filter((x) => !f?.partnerId || x.partnerId === f.partnerId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async statement(id) { return (await col("statements").doc(id).get()).data() as Statement | undefined; },
    async suppliers() { return (await col("suppliers").get()).docs.map((d) => d.data() as Supplier); },
    async orderCandidates() { return candidates(await repo.stock(), await repo.purchaseOrders()); },
    async purchaseOrders() { return (await col("purchaseOrders").get()).docs.map((d) => d.data() as PurchaseOrder).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); },
    async createPurchaseOrder(i) {
      if (!/^[A-Za-z0-9-]{8,64}$/.test(i.requestKey)) return fail("リクエストが不正です");
      const m = await masters();
      const sup = (await repo.suppliers()).find((x) => x.id === i.supplierId);
      if (!sup) return fail("仕入先が不正です");
      const merged = new Map<string, number>();
      for (const l of i.lines) {
        const it = m.items.find((x) => x.id === l.itemId && x.kind === "product");
        if (!it) return fail("商品が不正です");
        if (it.supplierId && it.supplierId !== sup.id) return fail(`${it.name} はこの仕入先の取扱いではありません`);
        if (!Number.isInteger(l.qty) || l.qty <= 0 || l.qty > MAX_QTY) return fail("数量が不正です（異常数量の検知）");
        merged.set(l.itemId, (merged.get(l.itemId) ?? 0) + l.qty);
      }
      if (merged.size === 0) return fail("明細がありません");
      const lines = [...merged].map(([itemId, qty]) => { const it = m.items.find((x) => x.id === itemId)!; return { itemId, name: it.name, qty, received: 0, unitCost: it.cost }; });
      const total = lines.reduce((a, l) => a + l.qty * l.unitCost, 0);
      if (total > ORDER_LIMIT_YEN) return fail(`1回の発注上限（${ORDER_LIMIT_YEN.toLocaleString()}円）を超えています`);
      return db.runTransaction(async (tx) => {
        const ref = col("purchaseOrders").doc(i.requestKey); // 決定的ID = 二重作成防止
        const prev = await tx.get(ref);
        if (prev.exists) return ok(prev.data() as PurchaseOrder);
        const n = await nextSeq(tx, "po-2026");
        const po: PurchaseOrder = { id: i.requestKey, no: `PO-2026-${String(n).padStart(4, "0")}`, supplierId: sup.id, supplierName: sup.name, status: "draft", lines, total, requestKey: i.requestKey, createdAt: nowIso(), receiptKeys: [] };
        tx.set(ref, po);
        return ok(po);
      });
    },
    async approvePurchaseOrder(id) {
      return db.runTransaction(async (tx) => {
        const ref = col("purchaseOrders").doc(id);
        const po = (await tx.get(ref)).data() as PurchaseOrder | undefined;
        if (!po) return fail("発注書が見つかりません");
        if (po.status === "ordered") return ok(po);
        if (po.status !== "draft") return fail("承認できない状態です");
        const done: PurchaseOrder = { ...po, status: "ordered", orderedAt: nowIso() }; // 送信はしない(記録のみ)
        tx.set(ref, done);
        return ok(done);
      });
    },
    async cancelPurchaseOrder(id, reason) {
      if (!reason.trim()) return fail("取消理由は必須です");
      return db.runTransaction(async (tx) => {
        const ref = col("purchaseOrders").doc(id);
        const po = (await tx.get(ref)).data() as PurchaseOrder | undefined;
        if (!po || po.status === "cancelled") return fail("発注書が見つかりません");
        if (po.lines.some((l) => l.received > 0)) return fail("入荷済みの発注書は取り消せません");
        tx.update(ref, { status: "cancelled", cancelReason: reason });
        return ok(undefined);
      });
    },
    async receivePurchaseOrder(id, qtys, receiptKey) {
      return db.runTransaction(async (tx) => {
        const ref = col("purchaseOrders").doc(id);
        const po = (await tx.get(ref)).data() as PurchaseOrder | undefined;
        if (!po) return fail("発注書が見つかりません");
        if (po.receiptKeys.includes(receiptKey)) return ok(po);
        if (po.status !== "ordered" && po.status !== "partial") return fail("発注済みの発注書のみ入荷できます");
        const add = qtys.filter((q) => q.qty > 0);
        if (add.length === 0) return fail("入荷数量を入力してください");
        for (const q of add) { const l = po.lines.find((x) => x.itemId === q.itemId); if (!l || !Number.isInteger(q.qty) || q.qty > l.qty - l.received) return fail("入荷数量が発注残を超えています"); }
        const bal = new Map<string, number>();
        for (const q of add) bal.set(q.itemId, await getBal(tx, q.itemId));
        const lines = po.lines.map((l) => ({ ...l }));
        for (const q of add) { lines.find((x) => x.itemId === q.itemId)!.received += q.qty; addMovement(tx, { itemId: q.itemId, type: "purchase_in", qty: q.qty, refType: "purchase", refId: po.id, reason: `入荷 ${po.no}`, at: nowIso() }, bal.get(q.itemId)!); }
        const done: PurchaseOrder = { ...po, lines, receiptKeys: [...po.receiptKeys, receiptKey], status: lines.every((l) => l.received >= l.qty) ? "received" : "partial" };
        tx.set(ref, done);
        return ok(done);
      });
    },
    async saveItem(item, actor) {
      const errs = validateItem(item);
      if (errs.length) return fail(errs.join(" / "));
      const m = await masters();
      const ex = m.items.find((x) => x.id === item.id || x.code === item.code);
      const id = ex?.id ?? item.id;
      await db.runTransaction(async (tx) => {
        tx.set(col("items").doc(id), { ...ex, ...item, id });
        audit(tx, { actor, action: ex ? "item.update" : "item.create", target: item.code, before: ex ?? null, after: item });
      });
      cache = undefined;
      return ok(undefined);
    },
    async importItems(rows, actor) {
      for (const r of rows) { const e = validateItem(r); if (e.length) return fail(`${r.code}: ${e.join(" / ")}`); }
      const m = await masters();
      let created = 0, updated = 0;
      await db.runTransaction(async (tx) => {
        for (const r of rows) {
          const ex = m.items.find((x) => x.code === r.code);
          const id = ex?.id ?? r.id;
          tx.set(col("items").doc(id), { ...ex, ...r, id });
          audit(tx, { actor, action: ex ? "item.update" : "item.create", target: r.code, before: ex ?? null, after: r });
          ex ? updated++ : created++;
        }
      });
      cache = undefined;
      return ok({ created, updated });
    },
    async auditLogs(limit = 50) { return (await col("auditLogs").orderBy("at", "desc").limit(limit).get()).docs.map((d) => d.data() as AuditEntry); },
    // ---- バナー ----
    async banners() { return (await col("banners").get()).docs.map((d) => d.data() as Banner).filter((b) => !b.deleted).sort((a, b) => a.order - b.order); },
    async saveBanner(input, actor) {
      const e = validateBanner(input); if (e) return fail(e);
      const ref = input.id ? col("banners").doc(input.id) : col("banners").doc();
      return db.runTransaction(async (tx) => {
        const before = (await tx.get(ref)).data() as Banner | undefined;
        if (input.id && (!before || before.deleted)) return fail("バナーが見つかりません");
        if (!input.id && (await tx.get(col("banners"))).docs.filter((d) => !d.data().deleted).length >= MAX_BANNERS) return fail(`バナーは${MAX_BANNERS}件までです`);
        // Firestoreは undefined を保存できないので取り除く
        const next = JSON.parse(JSON.stringify({ ...input, id: ref.id, updatedAt: nowIso() })) as Banner;
        tx.set(ref, next);
        audit(tx, JSON.parse(JSON.stringify({ actor, action: "banner.save", target: ref.id, before: before && forAudit(before), after: forAudit(next) })));
        return ok(next);
      });
    },
    async deleteBanner(id, actor) {
      const ref = col("banners").doc(id);
      return db.runTransaction(async (tx) => {
        const b = (await tx.get(ref)).data() as Banner | undefined;
        if (!b || b.deleted) return fail("バナーが見つかりません");
        tx.set(ref, { ...b, deleted: true, updatedAt: nowIso() });
        audit(tx, { actor, action: "banner.delete", target: id, before: JSON.parse(JSON.stringify(forAudit(b))) });
        return ok(undefined);
      });
    },
    // ---- 予定・予約 ----
    async bookingSettings() { return readSettings(); },
    async saveBookingSettings(x, actor) {
      const e = validateBookingSettings(x); if (e) return fail(e);
      await db.runTransaction(async (tx) => { const before = await readSettings(tx); tx.set(settingsRef(), x); audit(tx, { actor, action: "settings.booking", target: "booking", before, after: x }); });
      return ok(undefined);
    },
    async shifts(f) {
      let q: FirebaseFirestore.Query = col("shifts");
      if (f?.partnerId) q = q.where("partnerId", "==", f.partnerId);
      return (await q.get()).docs.map((d) => d.data() as Shift).filter((x) => !x.deleted && (!f?.from || x.date >= f.from) && (!f?.to || x.date <= f.to)).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
    },
    async addShifts(partnerId, list) {
      if (!(await masters()).partners.some((p) => p.id === partnerId)) return fail("提携先が見つかりません");
      if (list.length === 0 || list.length > 120) return fail("登録するシフトは1〜120件にしてください");
      return db.runTransaction(async (tx) => {
        const lock = col("shiftLocks").doc(partnerId); await tx.get(lock); // 同じ提携先の同時登録を直列化
        const work = (await tx.get(col("shifts").where("partnerId", "==", partnerId))).docs.map((d) => d.data() as Shift);
        const add: Shift[] = [];
        for (const x of list) { const e = validateShift(x, [...work, ...add]); if (e) return fail(e); const ref = col("shifts").doc(); add.push({ id: ref.id, partnerId, date: x.date, start: x.start, end: x.end, note: x.note, createdAt: nowIso() }); }
        add.forEach((x) => tx.set(col("shifts").doc(x.id), x));
        tx.set(lock, { at: nowIso() });
        return ok(add.length);
      });
    },
    async deleteShift(id, partnerId) {
      return db.runTransaction(async (tx) => {
        const x = (await tx.get(col("shifts").doc(id))).data() as Shift | undefined;
        if (!x || x.deleted || (partnerId && x.partnerId !== partnerId)) return fail("シフトが見つかりません");
        tx.update(col("shifts").doc(id), { deleted: true }); return ok(undefined);
      });
    },
    async appointments(f) {
      let q: FirebaseFirestore.Query = col("appointments");
      if (f?.ownerId) q = q.where("ownerId", "==", f.ownerId);
      return (await q.get()).docs.map((d) => d.data() as Appointment).filter((a) => (!f?.ownerType || a.ownerType === f.ownerType) && (!f?.from || a.date >= f.from) && (!f?.to || a.date <= f.to)).sort((a, b) => `${a.date}${a.start ?? ""}`.localeCompare(`${b.date}${b.start ?? ""}`));
    },
    async appointment(id) { return (await col("appointments").doc(id).get()).data() as Appointment | undefined; },
    async saveAppointment(i) {
      const e = validateAppointment(i); if (e) return fail(e);
      if (i.ownerType === "partner" && !(await masters()).partners.some((p) => p.id === i.ownerId)) return fail("提携先が見つかりません");
      const now = nowIso();
      const data = { ownerType: i.ownerType, ownerId: i.ownerType === "admin" ? "admin" : i.ownerId, kind: i.kind, title: i.title.trim(), date: i.date, start: i.start || null, end: i.end || null, place: i.place ?? null, customerId: i.customerId || null, note: i.note ?? null };
      return db.runTransaction(async (tx) => {
        if (i.id) {
          const ref = col("appointments").doc(i.id); const cur = (await tx.get(ref)).data() as Appointment | undefined;
          if (!cur) return fail("予定が見つかりません");
          const next = { ...cur, ...data, status: i.status ?? cur.status, updatedAt: now } as Appointment; tx.set(ref, next); return ok(next);
        }
        const ref = col("appointments").doc();
        const a = { id: ref.id, ...data, status: "planned", createdAt: now, updatedAt: now } as Appointment; tx.set(ref, a); return ok(a);
      });
    },
    async bookService(i) {
      const m = await masters();
      const item = m.items.find((x) => x.id === i.itemId);
      const c = m.customers.find((x) => x.id === i.customerId);
      if (!c || !c.branches.includes(i.branchName)) return fail("店舗が正しくありません");
      if (!i.vehicle.trim()) return fail("車種を入力してください");
      if (!/^[A-Za-z0-9-]{8,64}$/.test(i.requestKey)) return fail("リクエストが不正です");
      return db.runTransaction(async (tx) => {
        const keyRef = col("requestKeys").doc(i.requestKey);
        const prev = await tx.get(keyRef);
        if (prev.exists) return ok(asOrder(await tx.get(orderRef(prev.data()!.orderId)))!); // 二重送信
        const lock = col("slotLocks").doc(i.date); await tx.get(lock); // 同じ日の同時予約を直列化(二重予約防止)
        const day = await dayData(tx, i.date);
        const d = decideBooking({ item, date: i.date, start: i.start, today: i.today, nowMin: i.nowMin, shifts: day.shifts, busy: busyOf(day.orders, day.appointments), settings: day.settings });
        if (!d.ok) return d;
        const n = await nextOrderSeq(tx, "service");
        const id = String(1000 + n);
        const p = prepareService(m, c, { ...i, vehicle: i.vehicle.trim() }, id, {
          status: d.value.partnerId ? "pending_approval" : "new", assignment: d.value.partnerId ? "pending" : "none", partnerId: d.value.partnerId,
          startTime: i.start, endTime: d.value.end, place: `${c.name} ${i.branchName}`, feeSnapshot: item!.partnerFee, bookedAt: nowIso(),
        });
        if (!p.ok) return p;
        const o = p.value.order;
        stageService(tx, p.value); tx.set(keyRef, { orderId: id, at: nowIso() }); tx.set(lock, { at: nowIso() });
        return ok(o);
      });
    },
    async assignService(orderId, partnerId, date, start, force) {
      const m = await masters();
      if (!m.partners.some((p) => p.id === partnerId)) return fail("提携先が見つかりません");
      return db.runTransaction(async (tx) => {
        const o = asOrder(await tx.get(orderRef(orderId)));
        if (!o || o.kind !== "service" || ["delivered", "cancelled", "in_progress", "awaiting_receipt"].includes(o.status)) return fail("この案件は担当を変更できません");
        const lock = col("slotLocks").doc(date); await tx.get(lock);
        const day = await dayData(tx, date);
        const item = m.items.find((x) => x.id === o.lines[0].itemId)!;
        const dur = o.startTime && o.endTime ? toMin(o.endTime) - toMin(o.startTime) : workMinutesOf(item, day.settings);
        const r = checkAssign({ partnerId, date, start, durationMin: dur, orderId, shifts: day.shifts, orders: day.orders, appointments: day.appointments, settings: day.settings, force });
        if (!r.ok) return r;
        const c = m.customers.find((x) => x.id === o.customerId);
        const next: Order = { ...o, partnerId, date, startTime: start, endTime: r.value.end, assignment: "pending", status: "pending_approval", feeSnapshot: o.feeSnapshot ?? item.partnerFee, place: o.place ?? `${c?.name ?? ""} ${o.branchName}`, declinedBy: (o.declinedBy ?? []).filter((x) => x !== partnerId) };
        tx.set(orderRef(orderId), next); tx.set(lock, { at: nowIso() });
        return ok(next);
      });
    },
    async customers() { return (await masters()).customers; },
    async partners() { return (await masters()).partners; },
    async items(kind) { return (await masters()).items.filter((i) => !kind || i.kind === kind); },
    async priceRules() { return (await masters()).rules; },
  };
  return repo;
}

/** デモデータ投入(冪等: 既存tenantは上書き)。マスター・注文・初期在庫。 */
export async function seedTenant(db: Firestore, tenantId: string, data: { shifts?: Shift[]; appointments?: Appointment[]; suppliers?: Supplier[]; customers: Customer[]; partners: Partner[]; items: Item[]; priceRules: PriceRule[]; orders: Order[]; movements: Movement[] }) {
  const T = db.collection("tenants").doc(tenantId);
  const batch = db.bulkWriter();
  batch.set(T, { name: "KWM LINK デモ事業者", createdAt: nowIso() });
  data.customers.forEach((x) => batch.set(T.collection("customers").doc(x.id), x));
  (data.suppliers ?? []).forEach((x) => batch.set(T.collection("suppliers").doc(x.id), x));
  data.partners.forEach((x) => batch.set(T.collection("partners").doc(x.id), x));
  data.items.forEach((x) => batch.set(T.collection("items").doc(x.id), x));
  data.priceRules.forEach((x) => batch.set(T.collection("priceRules").doc(x.id), x));
  data.orders.forEach((x, i) => batch.set(T.collection("orders").doc(x.id), { ...x, seq: i + 1 }));
  (data.shifts ?? []).forEach((x) => batch.set(T.collection("shifts").doc(x.id), x));
  (data.appointments ?? []).forEach((x) => batch.set(T.collection("appointments").doc(x.id), x));
  const bal = new Map<string, number>();
  data.movements.forEach((m) => { batch.set(T.collection("movements").doc(m.id), m); bal.set(m.itemId, (bal.get(m.itemId) ?? 0) + m.qty); });
  bal.forEach((onHand, id) => batch.set(T.collection("inventory").doc(id), { onHand }));
  await batch.close();
}
export type { DocumentReference };
