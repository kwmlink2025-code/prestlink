"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { repo } from "@/lib/repo";
import { requireArea, requireSession } from "@/lib/auth";

export async function respond(formData: FormData) {
  await requireArea("partner");
  const id = String(formData.get("id"));
  const res = formData.get("res") === "approved" ? "approved" : "declined";
  await repo.respondAssignment(id, res);
  revalidatePath("/", "layout");
  redirect("/partner/requests");
}
export async function advance(formData: FormData) {
  await requireArea("admin");
  await repo.advance(String(formData.get("id")), String(formData.get("status")) as never);
  revalidatePath("/", "layout");
}
export async function createRequest(formData: FormData) {
  await requireArea("customer");
  const itemId = String(formData.get("itemId") ?? "");
  const vehicle = String(formData.get("vehicle") ?? "").trim();
  const date = String(formData.get("date") ?? "");
  if (!itemId || !vehicle || !date) return; // サーバー側検証(本番はZod)
  await repo.createServiceOrder({
    customerId: (await requireSession()).customerId, branchName: String(formData.get("branch") ?? "横浜店"), itemId, vehicle,
    plate: String(formData.get("plate") ?? ""), date, note: String(formData.get("note") ?? ""),
  });
  revalidatePath("/", "layout");
  redirect("/customer/history");
}

export type FormState = { error?: string; ok?: string } | undefined;

export async function placeOrder(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireArea("customer");
  const lines = [...formData.keys()].filter((k) => k.startsWith("qty_")).map((k) => ({ itemId: k.slice(4), qty: Number(formData.get(k) || 0) })).filter((l) => l.qty !== 0);
  const date = String(formData.get("date") ?? "");
  if (!date) return { error: "納品希望日を入力してください" };
  const res = await repo.placeProductOrder({
    customerId: (await requireSession()).customerId, branchName: String(formData.get("branch") ?? "横浜店"), lines, date,
    deliveryMethod: formData.get("method") === "courier" ? "courier" : "own", requestKey: String(formData.get("requestKey") ?? ""), note: String(formData.get("note") ?? ""),
  });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect("/customer/history");
}
export async function deliverOrder(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.deliver(String(formData.get("id")));
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}
export async function receiveStock(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.receiveStock(String(formData.get("itemId")), Number(formData.get("qty")), String(formData.get("reason") ?? ""));
  revalidatePath("/admin/inventory");
  return res.ok ? undefined : { error: res.error };
}
export async function stocktake(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.stocktake(String(formData.get("itemId")), Number(formData.get("actual")), String(formData.get("reason") ?? ""));
  revalidatePath("/admin/inventory");
  return res.ok ? undefined : { error: res.error };
}

const toPhotos = (v: FormDataEntryValue[]) => v.map(String).filter(Boolean).map((dataUrl) => ({ dataUrl, at: new Date().toISOString() }));

export async function startWork(formData: FormData) {
  await requireArea("partner");
  await repo.startWork(String(formData.get("id")), (await requireSession()).partnerId);
  revalidatePath("/", "layout");
  redirect(`/partner/work/${String(formData.get("id"))}`);
}
export async function submitWorkReport(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireArea("partner");
  const id = String(formData.get("id"));
  const materials = [...formData.keys()].filter((k) => k.startsWith("mat_")).map((k) => ({ itemId: k.slice(4), qty: Number(formData.get(k) || 0) }));
  const res = await repo.submitReport(id, (await requireSession()).partnerId, {
    before: toPhotos(formData.getAll("before")), after: toPhotos(formData.getAll("after")), materials,
    additionalWork: String(formData.get("additionalWork") ?? "") || undefined, issues: String(formData.get("issues") ?? "") || undefined, note: String(formData.get("note") ?? "") || undefined,
  });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect(`/partner/work/${id}/sign`);
}
export async function signDelivery(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireArea("partner");
  const id = String(formData.get("id"));
  // 受領者名は取引先(請求書の宛名)をサーバー側で決める。受け取った方の氏名は任意で添える。
  const o = await repo.order(id);
  const c = o && (await repo.customers()).find((x) => x.id === o.customerId);
  if (!c) return { error: "取引先が見つかりません" };
  const person = String(formData.get("receiverPerson") ?? "").trim().slice(0, 40);
  const company = c.billTo ?? c.name;
  const res = await repo.signAndDeliver(id, (await requireSession()).partnerId, { signatureDataUrl: String(formData.get("signature") ?? ""), receiverName: person ? `${company}（${person}）` : company });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect(`/partner/requests/${id}`);
}
export async function reissueDoc(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.reissue(String(formData.get("docId")), String(formData.get("reason") ?? ""));
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}
export async function sendDoc(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireArea("admin");
  const to = String(formData.get("to") ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return { error: "送信先メールアドレスを確認してください" };
  const res = await repo.recordSend(String(formData.get("docId")), to);
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}

// ---- 請求・入金(管理者のみ) ----
export async function createInvoiceDraft(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.createInvoiceDraft(String(f.get("customerId")), String(f.get("cutoff")));
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}
export async function issueInvoiceAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.issueInvoice(String(f.get("id")));
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}
export async function voidInvoiceAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.voidInvoice(String(f.get("id")), String(f.get("reason") ?? ""));
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}
export async function recordPaymentAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.recordPayment({
    customerId: String(f.get("customerId")), amount: Number(f.get("amount")), fee: Number(f.get("fee") || 0),
    date: String(f.get("date")), method: (["bank", "cash", "other"].includes(String(f.get("method"))) ? String(f.get("method")) : "bank") as "bank", requestKey: String(f.get("requestKey")),
  });
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}

// ---- 委託費の精算(管理者のみ) ----
export async function createStatementAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.createStatement(String(f.get("partnerId")), String(f.get("cutoff")));
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}
export async function issueStatementAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.issueStatement(String(f.get("id")));
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}
export async function payStatementAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.markStatementPaid(String(f.get("id")), String(f.get("date")));
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}
export async function voidStatementAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.voidStatement(String(f.get("id")), String(f.get("reason") ?? ""));
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}

// ---- 仕入(管理者のみ。自動発注は無効=すべて人が承認) ----
export async function createPOAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const lines = [...f.keys()].filter((k) => k.startsWith("qty_")).map((k) => ({ itemId: k.slice(4), qty: Number(f.get(k) || 0) })).filter((l) => l.qty > 0);
  const res = await repo.createPurchaseOrder({ supplierId: String(f.get("supplierId")), lines, requestKey: String(f.get("requestKey")) });
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}
export async function approvePOAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.approvePurchaseOrder(String(f.get("id")));
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}
export async function cancelPOAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const res = await repo.cancelPurchaseOrder(String(f.get("id")), String(f.get("reason") ?? ""));
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}
export async function receivePOAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const qtys = [...f.keys()].filter((k) => k.startsWith("qty_")).map((k) => ({ itemId: k.slice(4), qty: Number(f.get(k) || 0) }));
  const res = await repo.receivePurchaseOrder(String(f.get("id")), qtys, String(f.get("receiptKey")));
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}

// ---- 商品マスター: 手入力 / CSV取り込み(プレビュー→反映) ----
import { previewItems, validateItem, type ImportRow } from "@/lib/catalog";
export type ImportState = { error?: string; headerError?: string; rows?: ImportRow[]; done?: string } | undefined;

export async function saveItemAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const n = (k: string) => (String(f.get(k) ?? "").trim() === "" ? undefined : Number(f.get(k)));
  const code = String(f.get("code") ?? "").trim();
  const item = { id: `it_${code}`, code, kind: f.get("kind") === "service" ? "service" : "product", name: String(f.get("name") ?? "").trim(), listPrice: n("listPrice") as number, standardPrice: n("standardPrice") as number, cost: n("cost") as number, taxRate: n("taxRate") as number, unit: String(f.get("unit") ?? "").trim(), minStock: n("minStock"), targetStock: n("targetStock"), workMinutes: n("workMinutes"), partnerFee: n("partnerFee") } as import("@/lib/domain").Item;
  const errs = validateItem(item);
  if (errs.length) return { error: errs.join(" / ") };
  const res = await repo.saveItem(item, "admin");
  revalidatePath("/", "layout");
  return res.ok ? undefined : { error: res.error };
}
export async function previewImportAction(_p: ImportState, f: FormData): Promise<ImportState> {
  await requireArea("admin");
  const csv = String(f.get("csv") ?? "");
  if (csv.length > 1_000_000) return { error: "ファイルが大きすぎます" };
  const p = previewItems(csv, await repo.items());
  return p.headerError ? { headerError: p.headerError } : { rows: p.rows };
}
export async function applyImportAction(_p: ImportState, f: FormData): Promise<ImportState> {
  await requireArea("admin");
  // 画面から送られた行は信用せず、CSVをサーバーで再検証してから反映する
  const p = previewItems(String(f.get("csv") ?? ""), await repo.items());
  if (p.headerError) return { headerError: p.headerError };
  if (p.rows.some((r) => r.action === "error")) return { rows: p.rows, error: "エラー行があるため反映しませんでした。修正してください" };
  const targets = p.rows.filter((r) => r.action === "create" || r.action === "update").map((r) => r.item!);
  if (targets.length === 0) return { rows: p.rows, done: "変更はありませんでした" };
  const res = await repo.importItems(targets, "admin");
  revalidatePath("/", "layout");
  return res.ok ? { done: `反映しました（新規 ${res.value.created} 件 / 更新 ${res.value.updated} 件）` } : { error: res.error };
}
