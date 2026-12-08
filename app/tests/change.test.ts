import { describe, it, expect } from "vitest";
import { r } from "./helper";
import { verifyOriginal } from "../src/lib/request";
import { planChange } from "../src/lib/change";
import { addDays, todayJST } from "../src/lib/dates";
import { items as seedItems, partners as seedPartners } from "../src/lib/repo/memory";
import type { EnteredBy, Order } from "../src/lib/domain";

const today = todayJST();
const cust: EnteredBy = { role: "customer", userId: "u-c1", name: "青木 太郎" };
const admin: EnteredBy = { role: "admin", userId: "u-admin", name: "管理者" };
let n = 0;
const key = () => `test-change-${Date.now()}-${++n}`;
const newOrder = async (over: Record<string, unknown> = {}) => {
  const res = await r.createServiceOrder({
    customerId: "c1", branchName: "横浜店", itemId: "s1", vehicle: "プリウス", plate: "横浜 300 あ 1", date: addDays(today, 7),
    meta: { request: { requesterName: "青木 太郎", optionItemIds: [] }, channel: "app", enteredBy: cust }, ...over,
  });
  if (!res.ok) throw new Error(res.error);
  return res.value;
};
const ask = (orderId: string, by: EnteredBy, patch: Parameters<typeof r.requestChange>[0]["patch"], over: Record<string, unknown> = {}) =>
  r.requestChange({ orderId, customerId: by.role === "customer" ? "c1" : undefined, by, reason: "お客様都合", patch, requestKey: key(), today, ...over });

describe("変更申請: 承認が要らない項目はその場で反映し、履歴を残す", () => {
  it("登録番号の変更は自動で反映される", async () => {
    const o = await newOrder();
    const res = await ask(o.id, cust, { plate: "横浜 300 い 9" });
    if (!res.ok) throw new Error(res.error);
    expect(res.value.status).toBe("approved");
    expect(res.value.auto).toBe(true);
    expect(res.value.changes[0]).toMatchObject({ key: "plate", before: "横浜 300 あ 1", after: "横浜 300 い 9", approval: false });
    const now = (await r.order(o.id))!;
    expect(now.plate).toBe("横浜 300 い 9");
    expect(now.revision).toBe(1);
    expect(now.changePending).toBeFalsy();
    expect((await r.changes(o.id)).length).toBe(1);
  });
  it("依頼原本は変更後も変わらず、改ざん検知も通る", async () => {
    const o = await newOrder();
    await ask(o.id, cust, { plate: "別の番号" });
    const org = (await r.original(o.id))!;
    expect(org.input.plate).toBe("横浜 300 あ 1");
    expect(verifyOriginal(org)).toBe(true);
  });
});

describe("変更申請: 承認が要る項目", () => {
  it("取引先の車種変更は承認待ちになり、受注は変わらない。承認待ち中は次の申請ができない", async () => {
    const o = await newOrder();
    const res = await ask(o.id, cust, { vehicle: "アルファード" });
    if (!res.ok) throw new Error(res.error);
    expect(res.value.status).toBe("pending");
    expect(res.value.needsApproval).toBe(true);
    const now = (await r.order(o.id))!;
    expect(now.vehicle).toBe("プリウス");
    expect(now.changePending).toBe(true);
    expect((await ask(o.id, cust, { note: "メモ" })).ok).toBe(false);
    expect((await r.pendingChanges({ customerId: "c1" })).some((c) => c.id === res.value.id)).toBe(true);
  });
  it("申請者本人は承認できない。相手方(管理者)が承認すると反映される", async () => {
    const o = await newOrder();
    const res = await ask(o.id, cust, { vehicle: "アルファード" });
    if (!res.ok) throw new Error(res.error);
    const self = await r.decideChange({ orderId: o.id, id: res.value.id, customerId: "c1", by: cust, decision: "approve" });
    expect(self.ok).toBe(false);
    const done = await r.decideChange({ orderId: o.id, id: res.value.id, by: admin, decision: "approve" });
    expect(done.ok).toBe(true);
    const now = (await r.order(o.id))!;
    expect(now.vehicle).toBe("アルファード");
    expect(now.revision).toBe(1);
    expect(now.changePending).toBe(false);
    const h = (await r.changes(o.id))[0];
    expect(h.status).toBe("approved");
    expect(h.decidedBy?.role).toBe("admin");
    expect(h.appliedRevision).toBe(1);
  });
  it("承認の再実行は何もしない(二重反映しない)", async () => {
    const o = await newOrder({ date: addDays(today, 8) });
    const res = await ask(o.id, cust, { date: addDays(today, 9) });
    if (!res.ok) throw new Error(res.error);
    const a = { orderId: o.id, id: res.value.id, by: admin, decision: "approve" as const };
    expect((await r.decideChange(a)).ok).toBe(true);
    expect((await r.decideChange(a)).ok).toBe(true);
    expect((await r.order(o.id))!.revision).toBe(1);
  });
  it("却下は理由が必須。却下すると受注は変わらず、次の申請ができる", async () => {
    const o = await newOrder();
    const res = await ask(o.id, cust, { vehicle: "ヴェルファイア" });
    if (!res.ok) throw new Error(res.error);
    expect((await r.decideChange({ orderId: o.id, id: res.value.id, by: admin, decision: "reject" })).ok).toBe(false);
    expect((await r.decideChange({ orderId: o.id, id: res.value.id, by: admin, decision: "reject", note: "対応できない車種です" })).ok).toBe(true);
    const now = (await r.order(o.id))!;
    expect(now.vehicle).toBe("プリウス");
    expect(now.changePending).toBe(false);
    expect((await r.changes(o.id))[0]).toMatchObject({ status: "rejected", decisionNote: "対応できない車種です" });
    expect((await ask(o.id, cust, { vehicle: "ノア" })).ok).toBe(true);
  });
  it("取り消しは申請者だけができる", async () => {
    const o = await newOrder();
    const res = await ask(o.id, cust, { vehicle: "ノア" });
    if (!res.ok) throw new Error(res.error);
    expect((await r.decideChange({ orderId: o.id, id: res.value.id, by: admin, decision: "withdraw" })).ok).toBe(false);
    expect((await r.decideChange({ orderId: o.id, id: res.value.id, customerId: "c1", by: cust, decision: "withdraw" })).ok).toBe(true);
    const now = (await r.order(o.id))!;
    expect(now.vehicle).toBe("プリウス");
    expect(now.changePending).toBe(false);
  });
  it("同じ requestKey の二重送信は同じ申請を返し、重複しない", async () => {
    const o = await newOrder();
    const k = key();
    const a = await ask(o.id, cust, { vehicle: "ノア" }, { requestKey: k });
    const b = await ask(o.id, cust, { vehicle: "ノア" }, { requestKey: k });
    if (!a.ok || !b.ok) throw new Error("failed");
    expect(b.value.id).toBe(a.value.id);
    expect((await r.changes(o.id)).length).toBe(1);
  });
  it("日時を変更して承認すると、決まっていた提携先の依頼は外れ、日程調整に戻る", async () => {
    const o = await newOrder();
    const pid = seedPartners[0].id;
    const as = await r.assignService(o.id, pid, addDays(today, 10), "10:00", true);
    if (!as.ok) throw new Error(as.error);
    const res = await ask(o.id, cust, { date: addDays(today, 12), startTime: "13:00" });
    if (!res.ok) throw new Error(res.error);
    expect((await r.order(o.id))!.partnerId).toBe(pid); // 承認前は変わらない
    await r.decideChange({ orderId: o.id, id: res.value.id, by: admin, decision: "approve" });
    const now = (await r.order(o.id))!;
    expect(now.date).toBe(addDays(today, 12));
    expect(now.startTime).toBe("13:00");
    expect(now.partnerId).toBeUndefined();
    expect(now.assignment).toBe("none");
    expect(now.status).toBe("scheduling");
  });
});

describe("変更申請: 請求金額・数量・権限", () => {
  it("取引先は単価を変更できない。管理者の単価変更は取引先の承認で反映される", async () => {
    const o = await newOrder();
    expect((await ask(o.id, cust, { lines: [{ itemId: "s1", unitPrice: 1000 }] })).ok).toBe(false);
    const res = await ask(o.id, admin, { lines: [{ itemId: "s1", unitPrice: 12345 }] });
    if (!res.ok) throw new Error(res.error);
    expect(res.value.status).toBe("pending");
    expect((await r.order(o.id))!.lines[0].unitPrice).not.toBe(12345);
    expect((await r.decideChange({ orderId: o.id, id: res.value.id, by: admin, decision: "approve" })).ok).toBe(false); // 申請者本人
    expect((await r.decideChange({ orderId: o.id, id: res.value.id, customerId: "c2", by: cust, decision: "approve" })).ok).toBe(false); // 他社
    expect((await r.decideChange({ orderId: o.id, id: res.value.id, customerId: "c1", by: cust, decision: "approve" })).ok).toBe(true);
    expect((await r.order(o.id))!.lines[0].unitPrice).toBe(12345);
    expect((await r.original(o.id))!.lines[0].unitPrice).not.toBe(12345); // 原本は受付時の価格のまま
  });
  it("他社の受注は変更申請できない", async () => {
    const o = await newOrder();
    const res = await r.requestChange({ orderId: o.id, customerId: "c2", by: cust, reason: "x", patch: { plate: "x" }, requestKey: key(), today });
    expect(res.ok).toBe(false);
  });
  it("承認待ちの間は納品完了にできない。却下すると進められる", async () => {
    const prod = seedItems.find((i) => i.kind === "product")!;
    const res0 = await r.placeProductOrder({ customerId: "c1", branchName: "横浜店", lines: [{ itemId: prod.id, qty: 1 }], date: addDays(today, 3), deliveryMethod: "own", requestKey: key() });
    if (!res0.ok) throw new Error(res0.error);
    const o = res0.value;
    const res = await ask(o.id, cust, { lines: [{ itemId: prod.id, qty: 2 }] });
    if (!res.ok) throw new Error(res.error);
    const blocked = await r.deliver(o.id);
    expect(blocked.ok).toBe(false);
    expect(!blocked.ok && blocked.error).toContain("承認待ち");
    await r.decideChange({ orderId: o.id, id: res.value.id, by: admin, decision: "reject", note: "在庫の都合" });
    const after = await r.deliver(o.id);
    expect(!after.ok && after.error.includes("承認待ち")).toBe(false);
  });
  it("商品の数量は承認後に反映される", async () => {
    const prod = seedItems.find((i) => i.kind === "product")!;
    const res0 = await r.placeProductOrder({ customerId: "c1", branchName: "横浜店", lines: [{ itemId: prod.id, qty: 1 }], date: addDays(today, 3), deliveryMethod: "own", requestKey: key() });
    if (!res0.ok) throw new Error(res0.error);
    const res = await ask(res0.value.id, cust, { lines: [{ itemId: prod.id, qty: 5 }] });
    if (!res.ok) throw new Error(res.error);
    await r.decideChange({ orderId: res0.value.id, id: res.value.id, by: admin, decision: "approve" });
    expect((await r.order(res0.value.id))!.lines[0].qty).toBe(5);
  });
  it("施工開始後・キャンセル後の案件は変更できない", async () => {
    const o = await newOrder();
    await r.advance(o.id, "cancelled");
    expect((await ask(o.id, cust, { plate: "x" })).ok).toBe(false);
  });
  it("変更履歴は監査ログに残る", async () => {
    const o = await newOrder();
    await ask(o.id, cust, { plate: "監査確認" });
    expect((await r.auditLogs(200)).some((a) => a.target === o.id && a.action === "order.change.applied")).toBe(true);
  });
});

describe("変更の検証(純関数)", () => {
  const base = { id: "1", no: "x", kind: "service", customerId: "c1", branchName: "b", channel: "app", status: "new", lines: [{ itemId: "s1", qty: 1, deliveredQty: 0, unitPrice: 100, listPrice: 100, appliedRule: "standard", taxRate: 10 }], invoiced: false, paid: false, vehicle: "A", request: { requesterName: "a", optionItemIds: [] } } as Order;
  const ctx = { today, role: "customer" as const, nameOf: () => "x" };
  it("理由なし・変更なし・不正値は拒否する", () => {
    expect("error" in planChange(base, { plate: "x" }, " ", ctx)).toBe(true);
    expect("error" in planChange(base, { vehicle: "A" }, "理由", ctx)).toBe(true);
    expect("error" in planChange(base, { vehicle: "" }, "理由", ctx)).toBe(true);
    expect("error" in planChange(base, { vin: "あ" }, "理由", ctx)).toBe(true);
    expect("error" in planChange(base, { date: "2000-01-01" }, "理由", ctx)).toBe(true);
    expect("error" in planChange(base, { startTime: "10:00" }, "理由", ctx)).toBe(true); // 日時未定
  });
  it("移行前の受注(依頼の記録なし)では、記録項目を変更できない", () => {
    expect("error" in planChange({ ...base, request: undefined }, { requesterName: "b" }, "理由", ctx)).toBe(true);
  });
});
