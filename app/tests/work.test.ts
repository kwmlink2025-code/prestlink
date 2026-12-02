import { describe, it, expect } from "vitest";
import { renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";
import { r } from "./helper";
import { DeliveryNote } from "../src/lib/pdf/DeliveryNote";
import { linesHash } from "../src/lib/hash";

const px = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const photo = { dataUrl: px, at: "2026-12-02T00:00:00Z" };
const onHand = async (id: string) => (await r.stock()).find((s) => s.item.id === id)!.onHand;

describe("施工 → 完了報告 → サイン → 納品書", () => {
  it("他の提携先は作業開始できない", async () => expect((await r.startWork("1001", "C")).ok).toBe(false));
  it("開始前は報告できない", async () => expect((await r.submitReport("1001", "B", { before: [photo], after: [photo], materials: [] })).ok).toBe(false));
  it("写真なしの完了報告は拒否", async () => {
    await r.startWork("1001", "B");
    expect((await r.submitReport("1001", "B", { before: [], after: [photo], materials: [] })).ok).toBe(false);
  });
  it("完了報告で材料が在庫台帳から減り、再送しても二重に減らない", async () => {
    const before = await onHand("p1");
    const input = { before: [photo], after: [photo], materials: [{ itemId: "p1", qty: 1 }] };
    expect((await r.submitReport("1001", "B", input)).ok).toBe(true);
    await r.submitReport("1001", "B", input);
    expect(await onHand("p1")).toBe(before - 1);
    expect((await r.order("1001"))!.status).toBe("awaiting_receipt");
  });
  it("サイン未入力・受領者名なしは拒否", async () => {
    expect((await r.signAndDeliver("1001", "B", { signatureDataUrl: "", receiverName: "青木" })).ok).toBe(false);
    expect((await r.signAndDeliver("1001", "B", { signatureDataUrl: px, receiverName: " " })).ok).toBe(false);
  });
  it("サインで納品完了・納品書発行・売上と委託費が計上、再実行しても二重にならない", async () => {
    const a = await r.signAndDeliver("1001", "B", { signatureDataUrl: px, receiverName: "青木 太郎" });
    const b = await r.signAndDeliver("1001", "B", { signatureDataUrl: px, receiverName: "青木 太郎" });
    expect(a.ok && b.ok && a.value.id === b.value.id).toBe(true);
    expect((await r.order("1001"))!.status).toBe("delivered");
    expect((await r.sales()).filter((s) => s.orderId === "1001")).toHaveLength(1);
    expect((await r.payables("B")).filter((p) => p.orderId === "1001")).toHaveLength(1);
    expect(a.ok && a.value.no).toMatch(/^DN-AOK-\d{4}-0001$/);
  });
  it("訂正は理由必須で旧版を無効化し、版が増える", async () => {
    const d = (await r.docs({ orderId: "1001" }))[0];
    expect((await r.reissue(d.id, "")).ok).toBe(false);
    await r.reissue(d.id, "宛名訂正");
    const after = (await r.doc(d.id))!;
    expect(after.versions.map((v) => v.version)).toEqual([1, 2]);
    expect(after.versions[0].voided).toBe(true);
  });
  it("明細ハッシュは単価・数量の変更で変わる(サイン流用防止)", async () => {
    const o = (await r.order("1001"))!;
    const h = linesHash(o.lines);
    expect(linesHash(o.lines.map((l) => ({ ...l, unitPrice: l.unitPrice + 1 })))).not.toBe(h);
  });
  it("日本語の納品書PDFが生成できる", async () => {
    const d = (await r.docs({ orderId: "1001" }))[0];
    const buf = await renderToBuffer(createElement(DeliveryNote, { s: d.versions[0].snapshot, version: 1 }) as never);
    expect(buf.subarray(0, 4).toString()).toBe("%PDF");
    expect(buf.length).toBeGreaterThan(5000);
    const fs = await import("node:fs"); fs.mkdirSync("/tmp/pl-out", { recursive: true }); fs.writeFileSync("/tmp/pl-out/note.pdf", buf);
  }, 60000);
});
