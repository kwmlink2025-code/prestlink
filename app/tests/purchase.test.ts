import { describe, it, expect } from "vitest";
import { r } from "./helper";
import { parseCsv, previewItems } from "../src/lib/catalog";
import { candidates } from "../src/lib/purchase";
import type { Item } from "../src/lib/domain";

describe("発注候補", () => {
  it("(販売可能在庫+発注残)が最低在庫を下回る商品だけ、適正在庫まで発注単位で提案", async () => {
    const c = await r.orderCandidates();
    const p2 = c.find((x) => x.itemId === "p2")!;
    expect(p2).toBeTruthy();
    expect(p2.suggest % 6).toBe(0); // 発注単位6
    expect(p2.available + p2.suggest).toBeGreaterThanOrEqual(p2.target);
    expect(c.find((x) => x.itemId === "p3")).toBeUndefined(); // 十分在庫あり
  });
  it("発注済みの発注残を考慮し、同じ商品を重複して候補にしない", async () => {
    const c = (await r.orderCandidates()).find((x) => x.itemId === "p2")!;
    const po = await r.createPurchaseOrder({ supplierId: "sup1", lines: [{ itemId: "p2", qty: c.suggest }], requestKey: "po-key-0001" });
    if (!po.ok) throw new Error(po.error);
    expect((await r.orderCandidates()).some((x) => x.itemId === "p2" && x.suggest > 0)).toBe(true); // 下書きは発注残に含めない
    await r.approvePurchaseOrder(po.value.id);
    expect((await r.orderCandidates()).some((x) => x.itemId === "p2")).toBe(false);
  });
  it("純粋関数: 発注残ぶんを差し引く", () => {
    const stock = [{ item: { id: "x", name: "x", unit: "本", minStock: 10, targetStock: 20, orderUnit: 5, cost: 100 } as Item, onHand: 3, reserved: 0, available: 3 }];
    expect(candidates(stock, [])[0].suggest).toBe(20);
    const open = [{ status: "ordered", lines: [{ itemId: "x", qty: 20, received: 0 }] }] as never;
    expect(candidates(stock, open)).toEqual([]);
  });
});
describe("発注書の安全装置と入荷", () => {
  it("同じrequestKeyは二重作成しない", async () => {
    const a = await r.createPurchaseOrder({ supplierId: "sup1", lines: [{ itemId: "p3", qty: 1 }], requestKey: "po-key-0002" });
    const b = await r.createPurchaseOrder({ supplierId: "sup1", lines: [{ itemId: "p3", qty: 1 }], requestKey: "po-key-0002" });
    expect(a.ok && b.ok && a.value.id === b.value.id).toBe(true);
  });
  it("上限金額・異常数量・不正商品は拒否", async () => {
    expect((await r.createPurchaseOrder({ supplierId: "sup1", lines: [{ itemId: "p1", qty: 9000 }], requestKey: "po-key-0003" })).ok).toBe(false);
    expect((await r.createPurchaseOrder({ supplierId: "sup1", lines: [{ itemId: "p1", qty: 99999 }], requestKey: "po-key-0004" })).ok).toBe(false);
    expect((await r.createPurchaseOrder({ supplierId: "sup1", lines: [{ itemId: "s1", qty: 1 }], requestKey: "po-key-0005" })).ok).toBe(false);
  });
  it("分納入荷で在庫が増え、同じ入荷の再送は二重計上しない。超過入荷は拒否", async () => {
    const po = (await r.purchaseOrders()).find((p) => p.status === "ordered")!;
    const l = po.lines[0];
    const before = (await r.stock()).find((s) => s.item.id === l.itemId)!.onHand;
    const half = Math.floor(l.qty / 2);
    expect((await r.receivePurchaseOrder(po.id, [{ itemId: l.itemId, qty: half }], "rcpt-key-0001")).ok).toBe(true);
    await r.receivePurchaseOrder(po.id, [{ itemId: l.itemId, qty: half }], "rcpt-key-0001");
    expect((await r.stock()).find((s) => s.item.id === l.itemId)!.onHand).toBe(before + half);
    expect((await r.receivePurchaseOrder(po.id, [{ itemId: l.itemId, qty: l.qty }], "rcpt-key-0002")).ok).toBe(false);
    const done = await r.receivePurchaseOrder(po.id, [{ itemId: l.itemId, qty: l.qty - half }], "rcpt-key-0003");
    expect(done.ok && done.value.status).toBe("received");
  });
  it("入荷済みは取消不可、下書きは理由付きで取消可", async () => {
    const recv = (await r.purchaseOrders()).find((p) => p.status === "received")!;
    expect((await r.cancelPurchaseOrder(recv.id, "誤り")).ok).toBe(false);
    const d = (await r.purchaseOrders()).find((p) => p.status === "draft")!;
    expect((await r.cancelPurchaseOrder(d.id, "")).ok).toBe(false);
    expect((await r.cancelPurchaseOrder(d.id, "不要になった")).ok).toBe(true);
  });
});
describe("商品マスターのCSV取り込み・手入力", () => {
  const head = "コード,種別,名称,定価,標準販売価格,仕入原価,税率,単位,最低在庫,適正在庫";
  it("CSVパース(BOM・引用符内のカンマ・改行)", () => {
    expect(parseCsv('﻿a,"b,c",d\r\n"x\ny",2,3\n')).toEqual([["a", "b,c", "d"], ["x\ny", "2", "3"]]);
  });
  it("プレビュー: 新規/更新/変更なし/エラー/重複を判別", async () => {
    const existing = await r.items();
    const csv = [head, "CHM-A,商品,ガラス系コーティング剤 A（100ml）,20000,18000,9000,10,本,10,20", "CHM-A,商品,重複,1,1,1,10,本,,", "NEW-1,商品,新商品,1000,900,500,10,本,5,10", "BAD,商品,,abc,1,1,10,本,,", "CHM-B,商品,メンテナンス剤 B（500ml）,8000,7500,3500,10,本,8,24"].join("\n");
    const rows = previewItems(csv, existing).rows;
    expect(rows.map((x) => x.action)).toEqual(["unchanged", "error", "create", "error", "update"]);
    expect(rows[4].changes).toEqual(["標準販売価格: 7000 → 7500"]);
    expect(rows[1].errors.join()).toContain("重複");
  });
  it("ヘッダー不足は取り込み不可", () => { expect(previewItems("コード,名称\nA,B", []).headerError).toContain("不足"); });
  it("反映で作成・更新され、監査ログに変更前後が残る。不正値は全体を拒否", async () => {
    const existing = await r.items();
    const { rows } = previewItems([head, "NEW-1,商品,新商品,1000,900,500,10,本,5,10", "CHM-B,商品,メンテナンス剤 B（500ml）,8000,7500,3500,10,本,8,24"].join("\n"), existing);
    const res = await r.importItems(rows.map((x) => x.item!), "admin");
    expect(res.ok && res.value).toEqual({ created: 1, updated: 1 });
    expect((await r.items()).find((i) => i.code === "CHM-B")!.standardPrice).toBe(7500);
    const log = (await r.auditLogs()).find((a) => a.target === "CHM-B");
    expect(log && (log.before as Item).standardPrice).toBe(7000);
    expect((await r.importItems([{ ...rows[0].item!, listPrice: -1 }], "admin")).ok).toBe(false);
  });
  it("手入力(saveItem)も検証と監査ログが働く", async () => {
    expect((await r.saveItem({ id: "x", code: "", kind: "product", name: "", listPrice: 1, standardPrice: 1, cost: 1, taxRate: 10, unit: "本" }, "admin")).ok).toBe(false);
    expect((await r.saveItem({ id: "it_M-1", code: "M-1", kind: "product", name: "手入力商品", listPrice: 500, standardPrice: 400, cost: 200, taxRate: 10, unit: "個" }, "admin")).ok).toBe(true);
  });
});
