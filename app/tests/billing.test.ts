import { describe, it, expect } from "vitest";
import { r } from "./helper";
import { summarize, allocate, dueDateOf } from "../src/lib/billing";

const base = { customerId: "c1", branchName: "横浜店", date: "2026-12-10", deliveryMethod: "own" as const };
async function deliveredOrder(key: string, qty: number) {
  const o = await r.placeProductOrder({ ...base, lines: [{ itemId: "p3", qty }], requestKey: key });
  if (!o.ok) throw new Error(o.error);
  const d = await r.deliver(o.value.id);
  if (!d.ok) throw new Error(d.error);
  return o.value;
}
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

describe("請求(純粋関数)", () => {
  it("税率ごとに集計して税を1回だけ端数処理", () => {
    const s = summarize([{ orderId: "a", orderNo: "a", deliveredOn: "", description: "", net: 2600, taxRate: 10 }, { orderId: "b", orderNo: "b", deliveredOn: "", description: "", net: 2605, taxRate: 10 }, { orderId: "c", orderNo: "c", deliveredOn: "", description: "", net: 1000, taxRate: 8 }]);
    expect(s.byRate).toEqual([{ rate: 10, net: 5205, tax: 520 }, { rate: 8, net: 1000, tax: 80 }]);
    expect(s.gross).toBe(6205 + 600);
  });
  it("支払期限は締め日の翌月末", () => { expect(dueDateOf("2026-12-31")).toBe("2027-01-31"); expect(dueDateOf("2026-01-31")).toBe("2026-02-28"); });
  it("入金は古い請求書から充当し、余りは過入金", () => {
    const a = allocate(1500, [{ id: "i2", gross: 1000, paid: 0, issuedAt: "2" }, { id: "i1", gross: 1000, paid: 0, issuedAt: "1" }]);
    expect(a.allocations).toEqual([{ invoiceId: "i1", amount: 1000, invoiceNo: undefined }, { invoiceId: "i2", amount: 500, invoiceNo: undefined }]);
    expect(allocate(3000, [{ id: "i1", gross: 1000, paid: 0 }]).unallocated).toBe(2000);
  });
});
describe("請求書 → 入金消込", () => {
  it("納品済み注文が請求対象になり、下書きは二重に作れない", async () => {
    await deliveredOrder("bill-key-0001", 2);
    expect((await r.billable(today)).find((b) => b.customerId === "c1")?.count).toBeGreaterThan(0);
    const a = await r.createInvoiceDraft("c1", today);
    expect(a.ok).toBe(true);
    const b = await r.createInvoiceDraft("c1", today); // 同じ注文は二重請求不可
    expect(b.ok).toBe(false);
  });
  it("確定で番号採番、再確定しても同じ番号", async () => {
    const draft = (await r.invoices({ customerId: "c1" }))[0];
    const a = await r.issueInvoice(draft.id), b = await r.issueInvoice(draft.id);
    expect(a.ok && b.ok && a.value.no === b.value.no).toBe(true);
    expect(a.ok && a.value.no).toMatch(/^IV-AOK-\d{4}-0001$/);
  });
  it("一部入金→残額入金で入金済、手数料込みで消込、二重登録不可", async () => {
    const inv = (await r.invoices({ customerId: "c1" }))[0];
    const half = Math.floor(inv.gross / 2);
    const p1 = await r.recordPayment({ customerId: "c1", amount: half, fee: 0, date: today, method: "bank", requestKey: "pay-key-0001" });
    expect(p1.ok && p1.value.unallocated).toBe(0);
    await r.recordPayment({ customerId: "c1", amount: half, fee: 0, date: today, method: "bank", requestKey: "pay-key-0001" }); // 二重
    expect((await r.invoice(inv.id))!.paid).toBe(half);
    const rest = inv.gross - half;
    await r.recordPayment({ customerId: "c1", amount: rest - 330, fee: 330, date: today, method: "bank", requestKey: "pay-key-0002" });
    expect((await r.invoice(inv.id))!.paid).toBe(inv.gross);
  });
  it("入金済み請求書は取消不可。未入金なら取消で解放され再請求できる", async () => {
    const paid = (await r.invoices({ customerId: "c1" }))[0];
    expect((await r.voidInvoice(paid.id, "誤り")).ok).toBe(false);
    await deliveredOrder("bill-key-0002", 1);
    const d = await r.createInvoiceDraft("c1", today);
    if (!d.ok) throw new Error(d.error);
    expect((await r.voidInvoice(d.value.id, "")).ok).toBe(false);
    expect((await r.voidInvoice(d.value.id, "金額確認のため")).ok).toBe(true);
    expect((await r.createInvoiceDraft("c1", today)).ok).toBe(true);
  });
  it("過入金は未充当として記録", async () => {
    const p = await r.recordPayment({ customerId: "c2", amount: 5000, fee: 0, date: today, method: "bank", requestKey: "pay-key-0003" });
    expect(p.ok && p.value.unallocated).toBe(5000);
  });
});

import { renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";
import { InvoicePDF } from "../src/lib/pdf/InvoicePDF";
describe("請求書PDF", () => {
  it("日本語の請求書PDFが生成できる", async () => {
    const inv = (await r.invoices({ customerId: "c1" })).find((i) => i.status === "issued")!;
    const buf = await renderToBuffer(createElement(InvoicePDF, { inv }) as never);
    expect(buf.subarray(0, 4).toString()).toBe("%PDF");
    (await import("node:fs")).writeFileSync("/tmp/pl-out/invoice.pdf", buf);
  }, 60000);
});
