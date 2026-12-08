"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { repo } from "@/lib/repo";
import { requireArea, requireSession } from "@/lib/auth";
import { todayJST } from "@/lib/dates";
import { planChange, type Decision } from "@/lib/change";
import type { ChangePatch, EnteredBy, FieldChange, Order } from "@/lib/domain";
import type { FormState } from "./actions";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** 画面の入力から「現在の受注と違う項目だけ」を取り出す(値が同じ項目は変更扱いにしない)。 */
function parsePatch(f: FormData, o: Order, role: EnteredBy["role"]): ChangePatch {
  const cur: Record<string, string> = { vehicle: o.vehicle ?? "", plate: o.plate ?? "", vin: o.request?.vin ?? "", requesterName: o.request?.requesterName ?? "", placeNote: o.request?.placeNote ?? "", note: o.note ?? "", desiredDeadline: o.request?.desiredDeadline ?? "", date: o.date ?? "", startTime: o.startTime ?? "" };
  const p: Record<string, string> = {};
  for (const k of Object.keys(cur)) if (f.has(k) && str(f, k) !== cur[k]) p[k] = str(f, k);
  const lines: NonNullable<ChangePatch["lines"]> = [];
  for (const l of o.lines) {
    const e: { itemId: string; qty?: number; unitPrice?: number } = { itemId: l.itemId };
    if (f.has(`qty:${l.itemId}`) && Number(str(f, `qty:${l.itemId}`)) !== l.qty) e.qty = Number(str(f, `qty:${l.itemId}`));
    if (role === "admin" && f.has(`price:${l.itemId}`) && Number(str(f, `price:${l.itemId}`)) !== l.unitPrice) e.unitPrice = Number(str(f, `price:${l.itemId}`));
    if (e.qty !== undefined || e.unitPrice !== undefined) lines.push(e);
  }
  return { ...p, ...(lines.length ? { lines } : {}) };
}

async function actor(area: "admin" | "customer") {
  const role = await requireArea(area);
  const s = await requireSession();
  if (area === "customer" && role !== "customer") return null; // 取引先の申請・承認は取引先のアカウントだけ
  const by: EnteredBy = { role: area, userId: s.uid ?? `${area}-demo`, name: area === "admin" ? "管理者" : "取引先" };
  return { by, customerId: area === "customer" ? s.customerId : undefined };
}

export interface ChangePreview { changes: FieldChange[]; needsApproval: boolean; approver: string }
export type ChangePreviewState = { error?: string; preview?: ChangePreview } | undefined;

async function load(f: FormData, area: "admin" | "customer") {
  const a = await actor(area);
  if (!a) return { error: "取引先のアカウントで操作してください" } as const;
  const o = await repo.order(str(f, "orderId"));
  if (!o || (a.customerId && o.customerId !== a.customerId)) return { error: "依頼が見つかりません" } as const;
  return { a, o } as const;
}

/** 変更内容の確認(差分の表示)。保存しない。 */
export async function previewChange(area: "admin" | "customer", f: FormData): Promise<ChangePreviewState> {
  const l = await load(f, area);
  if ("error" in l) return { error: l.error };
  const items = await repo.items();
  const plan = planChange(l.o, parsePatch(f, l.o, area), str(f, "reason"), { today: todayJST(), role: area, nameOf: (id) => items.find((i) => i.id === id)?.name ?? id });
  if ("error" in plan) return { error: plan.error };
  return { preview: { changes: plan.changes, needsApproval: plan.needsApproval, approver: area === "customer" ? "担当者（管理者）" : "取引先" } };
}

/** 変更の申請。承認が不要な項目だけならその場で反映される。 */
export async function submitChange(area: "admin" | "customer", f: FormData): Promise<FormState> {
  const l = await load(f, area);
  if ("error" in l) return { error: l.error };
  const res = await repo.requestChange({ orderId: l.o.id, customerId: l.a.customerId, by: l.a.by, reason: str(f, "reason"), patch: parsePatch(f, l.o, area), requestKey: str(f, "requestKey") || randomUUID(), today: todayJST() });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  return { ok: res.value.status === "approved" ? "変更を反映しました" : "変更を申請しました。相手方の承認をお待ちください" };
}

/** 承認・却下・取り消し。 */
export async function decideChangeAction(area: "admin" | "customer", _p: FormState, f: FormData): Promise<FormState> {
  const a = await actor(area);
  if (!a) return { error: "取引先のアカウントで操作してください" };
  const d = str(f, "decision") as Decision;
  if (!["approve", "reject", "withdraw"].includes(d)) return { error: "操作が不正です" };
  const res = await repo.decideChange({ orderId: str(f, "orderId"), id: str(f, "id"), customerId: a.customerId, by: a.by, decision: d, note: str(f, "note") });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  const back = str(f, "returnTo");
  if (/^\/(admin|customer)\/[A-Za-z0-9/_-]*$/.test(back)) redirect(`${back}?changed=${d === "approve" ? "approved" : d === "reject" ? "rejected" : "withdrawn"}`); // 処理後はカードが消えるため、結果は移動先で表示する
  return { ok: "処理しました" };
}
export async function adminDecideChange(p: FormState, f: FormData) { return decideChangeAction("admin", p, f); }
export async function customerDecideChange(p: FormState, f: FormData) { return decideChangeAction("customer", p, f); }
export async function adminPreviewChange(_p: ChangePreviewState, f: FormData) { return previewChange("admin", f); }
export async function customerPreviewChange(_p: ChangePreviewState, f: FormData) { return previewChange("customer", f); }
export async function adminSubmitChange(_p: FormState, f: FormData) { return submitChange("admin", f); }
export async function customerSubmitChange(_p: FormState, f: FormData) { return submitChange("customer", f); }
