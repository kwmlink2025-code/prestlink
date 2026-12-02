import { describe, it, expect } from "vitest";
import { r } from "./helper";

const base = { customerId: "c1", branchName: "横浜店", date: "2026-12-10", deliveryMethod: "own" as const };
const onHand = async (id: string) => (await r.stock()).find((s) => s.item.id === id)!.onHand;

describe("商品注文と在庫台帳", () => {
  it("専用価格で注文が作られ、価格はスナップショットされる", async () => {
    const res = await r.placeProductOrder({ ...base, lines: [{ itemId: "p1", qty: 2 }], requestKey: "req-key-k1" });
    expect(res.ok && res.value.lines[0].unitPrice).toBe(14000);
  });
  it("同じrequestKeyの二重送信は注文を増やさない", async () => {
    const n = (await r.orders()).length;
    await r.placeProductOrder({ ...base, lines: [{ itemId: "p1", qty: 2 }], requestKey: "req-key-k1" });
    expect((await r.orders()).length).toBe(n);
  });
  it("不正な数量・商品は拒否", async () => {
    expect((await r.placeProductOrder({ ...base, lines: [{ itemId: "p1", qty: 0 }], requestKey: "req-key-k2" })).ok).toBe(false);
    expect((await r.placeProductOrder({ ...base, lines: [{ itemId: "s1", qty: 1 }], requestKey: "req-key-k3" })).ok).toBe(false);
  });
  it("納品完了で在庫が台帳から減り、再実行しても二重に減らない", async () => {
    const before = await onHand("p3");
    const res = await r.placeProductOrder({ ...base, lines: [{ itemId: "p3", qty: 4 }], requestKey: "req-key-k4" });
    if (!res.ok) throw new Error();
    await r.deliver(res.value.id); await r.deliver(res.value.id);
    expect(await onHand("p3")).toBe(before - 4);
  });
  it("在庫不足の納品は拒否され台帳は変わらない", async () => {
    const res = await r.placeProductOrder({ ...base, lines: [{ itemId: "p2", qty: 999 }], requestKey: "req-key-k5" });
    if (!res.ok) throw new Error();
    const before = await onHand("p2");
    expect((await r.deliver(res.value.id)).ok).toBe(false);
    expect(await onHand("p2")).toBe(before);
  });
  it("棚卸は理由必須で差異を調整として記録", async () => {
    expect((await r.stocktake("p1", 10, " ")).ok).toBe(false);
    const cur = await onHand("p1");
    const res = await r.stocktake("p1", cur - 1, "破損確認");
    expect(res.ok && res.value).toBe(-1);
    expect(await onHand("p1")).toBe(cur - 1);
  });
  it("引当: 未納品の注文ぶんが販売可能在庫から引かれる", async () => {
    const row = (await r.stock()).find((s) => s.item.id === "p1")!;
    expect(row.available).toBe(row.onHand - row.reserved);
    expect(row.reserved).toBeGreaterThan(0);
  });
});
