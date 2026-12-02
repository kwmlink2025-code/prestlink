import { describe, it, expect } from "vitest";
import { r } from "./helper";
import { summarizeStatement, payoutCsv } from "../src/lib/payout";

const px = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const photo = { dataUrl: px, at: "2026-12-02T00:00:00Z" };
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

describe("委託費の精算(純粋関数)", () => {
  it("適格請求書発行事業者は消費税を上乗せ、非登録は上乗せなし", () => {
    expect(summarizeStatement([{ orderId: "a", orderNo: "a", deliveredOn: "", amountNet: 14000 }], true)).toEqual({ net: 14000, tax: 1400, total: 15400 });
    expect(summarizeStatement([{ orderId: "a", orderNo: "a", deliveredOn: "", amountNet: 9000 }], false)).toEqual({ net: 9000, tax: 0, total: 9000 });
  });
  it("振込CSVは口座未登録を明示し、Excelで文字化けしない(BOM付き)", () => {
    const csv = payoutCsv([{ st: { total: 100, partnerName: "X", no: "PS-1" } as never, partner: undefined }], "2026-12-25");
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain("（未登録）");
  });
});
describe("委託費 → 支払明細書 → 支払", () => {
  it("施工完了(サイン)で委託費が確定し、精算対象になる", async () => {
    await r.startWork("1001", "B");
    await r.submitReport("1001", "B", { before: [photo], after: [photo], materials: [] });
    const d = await r.signAndDeliver("1001", "B", { signatureDataUrl: px, receiverName: "青木" });
    expect(d.ok).toBe(true);
    const due = await r.payoutsDue(today);
    expect(due).toEqual([expect.objectContaining({ partnerId: "B", count: 1, net: 14000 })]);
  });
  it("下書き作成で紐付き、同じ委託費は二重に精算できない", async () => {
    const a = await r.createStatement("B", today);
    expect(a.ok && a.value.total).toBe(15400);
    expect((await r.createStatement("B", today)).ok).toBe(false);
    expect(await r.payoutsDue(today)).toEqual([]);
  });
  it("発行で番号採番(再発行しても同じ)、支払済は冪等", async () => {
    const st = (await r.statements({ partnerId: "B" }))[0];
    const a = await r.issueStatement(st.id), b = await r.issueStatement(st.id);
    expect(a.ok && b.ok && a.value.no === b.value.no).toBe(true);
    expect(a.ok && a.value.no).toMatch(/^PS-B-\d{4}-0001$/);
    expect((await r.markStatementPaid(st.id, today)).ok).toBe(true);
    expect((await r.markStatementPaid(st.id, today)).ok).toBe(true);
    expect((await r.payables("B"))[0].status).toBe("paid");
  });
  it("支払済みの明細書は取消不可", async () => {
    const st = (await r.statements({ partnerId: "B" }))[0];
    expect((await r.voidStatement(st.id, "誤り")).ok).toBe(false);
  });
  it("未払いの下書きは理由付きで取消でき、対象が精算可能に戻る", async () => {
    await r.startWork("1004", "C").catch(() => undefined); // C担当の別案件(サイン前の状態)
    // 1004は受領確認待ち。サインして委託費を発生させる
    const d = await r.signAndDeliver("1004", "C", { signatureDataUrl: px, receiverName: "清水" });
    expect(d.ok).toBe(true);
    const st = await r.createStatement("C", today);
    if (!st.ok) throw new Error(st.error);
    expect(st.value.total).toBe(9000); // 非登録: 税の上乗せなし
    expect((await r.voidStatement(st.value.id, "")).ok).toBe(false);
    expect((await r.voidStatement(st.value.id, "金額確認のため")).ok).toBe(true);
    expect((await r.payoutsDue(today))[0]?.partnerId).toBe("C");
  });
});

import { renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";
import { StatementPDF } from "../src/lib/pdf/StatementPDF";
describe("支払明細書PDF", () => {
  it("日本語のPDFが生成できる", async () => {
    const s = (await r.statements({ partnerId: "B" }))[0];
    const buf = await renderToBuffer(createElement(StatementPDF, { s }) as never);
    expect(buf.subarray(0, 4).toString()).toBe("%PDF");
    (await import("node:fs")).writeFileSync("/tmp/pl-out/statement.pdf", buf);
  }, 60000);
});
