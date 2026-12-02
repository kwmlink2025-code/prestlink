import { describe, it, expect } from "vitest";
import { resolvePrice } from "../src/lib/pricing";
import { partnerFee, splitFee } from "../src/lib/fee";
import { findConflicts } from "../src/lib/schedule";
import type { Item, PriceRule } from "../src/lib/domain";

const item: Item = { id: "p1", kind: "product", code: "A", name: "A剤", listPrice: 20000, standardPrice: 18000, cost: 9000, taxRate: 10, unit: "本" };
const base = { date: "2026-12-02", customerId: "c1", branchId: "b1" };
const rule = (o: Partial<PriceRule>): PriceRule => ({ id: "r", scope: "customer", scopeId: "c1", targetId: "p1", method: "ratio_of_list", value: 70, ...o });

describe("price", () => {
  it("掛率70%と値引率30%は同額(14,000)", () => {
    expect(resolvePrice(item, [rule({})], base).unitPrice).toBe(14000);
    expect(resolvePrice(item, [rule({ method: "discount_rate", value: 30 })], base).unitPrice).toBe(14000);
  });
  it("店舗別が法人別より優先", () => {
    const r = resolvePrice(item, [rule({ id: "c" }), rule({ id: "b", scope: "branch", scopeId: "b1", method: "fixed", value: 13000 })], base);
    expect(r.unitPrice).toBe(13000);
    expect(r.ruleId).toBe("b");
  });
  it("期間外ルールは無視され標準価格", () => {
    expect(resolvePrice(item, [rule({ validTo: "2026-11-30" })], base).unitPrice).toBe(18000);
  });
  it("他法人のルールは適用されない", () => {
    expect(resolvePrice(item, [rule({ scopeId: "c2" })], base).unitPrice).toBe(18000);
  });
});
describe("fee", () => {
  it("割合は税抜値引後基準", () => expect(partnerFee({ type: "ratio", pct: 40 }, 15000)).toBe(6000));
  it("均等割は合計一致", () => { const s = splitFee(10001, 3); expect(s.reduce((a, b) => a + b)).toBe(10001); });
  it("個別指定の不一致はエラー", () => expect(() => splitFee(100, 2, [10, 20])).toThrow());
});
describe("schedule", () => {
  const ex = [{ assigneeId: "B", date: "2026-12-05", start: "10:00", end: "13:00", status: "confirmed" as const }];
  it("重複を検出", () => expect(findConflicts(ex, { ...ex[0], start: "12:00", end: "14:00" })).toHaveLength(1));
  it("移動時間不足を検出", () => expect(findConflicts(ex, { ...ex[0], start: "13:10", end: "15:00" })).toHaveLength(1));
  it("十分な間隔は可", () => expect(findConflicts(ex, { ...ex[0], start: "14:00", end: "15:00" })).toHaveLength(0));
  it("別担当者は可", () => expect(findConflicts(ex, { ...ex[0], assigneeId: "C" })).toHaveLength(0));
});
