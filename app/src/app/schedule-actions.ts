"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { repo } from "@/lib/repo";
import { requireArea, requireSession } from "@/lib/auth";
import { addDays, dow, nowMinJST, todayJST } from "@/lib/dates";
import type { AppointmentKind, BookingSettings } from "@/lib/domain";
import type { FormState } from "./actions";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** 取引先: 施工依頼。予約枠を選んだ場合は予約(自動で提携先に依頼)、選ばない場合は「日時を相談」として受付。 */
export async function submitServiceRequest(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("customer");
  const s = await requireSession();
  const base = { customerId: s.customerId, branchName: str(f, "branch"), itemId: str(f, "itemId"), vehicle: str(f, "vehicle"), plate: str(f, "plate"), note: str(f, "note") };
  if (!base.itemId || !base.vehicle) return { error: "施工メニューと車種を入力してください" };
  if (f.get("mode") === "consult") {
    const date = str(f, "consultDate");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < todayJST()) return { error: "希望日を選んでください" };
    await repo.createServiceOrder({ ...base, date });
  } else {
    const res = await repo.bookService({ ...base, date: str(f, "date"), start: str(f, "start"), requestKey: str(f, "requestKey") || randomUUID(), today: todayJST(), nowMin: nowMinJST() });
    if (!res.ok) return { error: res.error };
  }
  revalidatePath("/", "layout");
  redirect("/customer/history?done=request");
}

/** シフト登録: 期間と曜日を指定してまとめて登録(提携先は本人分、管理者は任意の提携先) */
export async function addShiftsAction(_p: FormState, f: FormData): Promise<FormState> {
  const s = await requireSession();
  const partnerId = s.role === "admin" ? str(f, "partnerId") : s.role === "partner" ? s.partnerId : "";
  if (!partnerId) return { error: "提携先を選んでください" };
  const from = str(f, "from"), to = str(f, "to") || from, start = str(f, "start"), end = str(f, "end");
  const days = f.getAll("dow").map(Number);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || to < from) return { error: "期間を正しく入力してください" };
  if (to > addDays(from, 92)) return { error: "一度に登録できる期間は3か月までです" };
  if (from < todayJST()) return { error: "過去の日付には登録できません" };
  const list: { date: string; start: string; end: string }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (days.length === 0 || days.includes(dow(d))) list.push({ date: d, start, end });
  if (list.length === 0) return { error: "選んだ曜日に当てはまる日がありません" };
  const r = await repo.addShifts(partnerId, list);
  if (!r.ok) return { error: r.error };
  revalidatePath("/", "layout");
  return { ok: `${r.value}日分のシフトを登録しました` };
}
export async function deleteShiftAction(_p: FormState, f: FormData): Promise<FormState> {
  const s = await requireSession();
  if (s.role === "customer") return { error: "権限がありません" };
  const r = await repo.deleteShift(str(f, "id"), s.role === "partner" ? s.partnerId : undefined);
  if (!r.ok) return { error: r.error };
  revalidatePath("/", "layout");
  return { ok: "シフトを削除しました" };
}

/** 予定(商談など)の登録・変更。提携先は自分の予定のみ。 */
export async function saveAppointmentAction(_p: FormState, f: FormData): Promise<FormState> {
  const s = await requireSession();
  if (s.role === "customer") return { error: "権限がありません" };
  const owner = s.role === "partner" ? `partner:${s.partnerId}` : str(f, "owner") || "admin:admin";
  const [ownerType, ownerId] = owner.split(":") as ["admin" | "partner", string];
  const id = str(f, "id") || undefined;
  if (id && s.role === "partner") { const cur = await repo.appointment(id); if (!cur || cur.ownerId !== s.partnerId) return { error: "予定が見つかりません" }; }
  const allDay = f.get("allDay") === "on";
  const r = await repo.saveAppointment({ id, ownerType, ownerId, kind: str(f, "kind") as AppointmentKind, title: str(f, "title"), date: str(f, "date"), start: allDay ? undefined : str(f, "start") || undefined, end: allDay ? undefined : str(f, "end") || undefined, place: str(f, "place") || undefined, customerId: str(f, "customerId") || undefined, note: str(f, "note") || undefined, status: (str(f, "status") || undefined) as never });
  if (!r.ok) return { error: r.error };
  revalidatePath("/", "layout");
  redirect(`/${s.role === "partner" ? "partner" : "admin"}/schedule?view=day&date=${r.value.date}`);
}

/** 管理者: 日時と担当を決めて提携先に依頼 */
export async function assignServiceAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const r = await repo.assignService(str(f, "orderId"), str(f, "partnerId"), str(f, "date"), str(f, "start"), f.get("force") === "on");
  if (!r.ok) return { error: r.error };
  revalidatePath("/", "layout");
  return { ok: "提携先に依頼しました（回答待ち）" };
}

export async function saveBookingSettingsAction(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const n = (k: string) => Number(f.get(k));
  const x: BookingSettings = { slotMinutes: n("slotMinutes"), travelMinutes: n("travelMinutes"), leadDays: n("leadDays"), horizonDays: n("horizonDays"), defaultWorkMinutes: n("defaultWorkMinutes"), autoAssign: f.get("autoAssign") === "on" };
  const r = await repo.saveBookingSettings(x, "admin");
  if (!r.ok) return { error: r.error };
  revalidatePath("/", "layout");
  return { ok: "予約の設定を保存しました" };
}
