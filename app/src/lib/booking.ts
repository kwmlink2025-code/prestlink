import type { Appointment, BookingSettings, Order, Shift } from "./domain";
import { addDays, toMin } from "./dates";

export const DEFAULT_BOOKING: BookingSettings = { slotMinutes: 30, travelMinutes: 30, leadDays: 1, horizonDays: 45, defaultWorkMinutes: 180, autoAssign: true };

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const addMin = (t: string, m: number) => hhmm(toMin(t) + m);

export interface Busy { partnerId: string; date: string; start: string; end: string }
/** 提携先の埋まっている時間(確定・回答待ちの施工、提携先の予定)。キャンセル・辞退は含めない。 */
export function busyOf(orders: Order[], appointments: Appointment[] = []): Busy[] {
  const b: Busy[] = [];
  for (const o of orders)
    if (o.kind === "service" && o.partnerId && o.date && o.startTime && o.endTime && o.status !== "cancelled" && (o.assignment === "approved" || o.assignment === "pending"))
      b.push({ partnerId: o.partnerId, date: o.date, start: o.startTime, end: o.endTime });
  for (const a of appointments)
    if (a.ownerType === "partner" && a.status !== "cancelled" && a.date)
      b.push({ partnerId: a.ownerId, date: a.date, start: a.start ?? "00:00", end: a.end ?? "23:59" }); // 時間未定の予定は終日扱い
  return b;
}
const overlaps = (s: number, e: number, b: Busy, travel: number) => s < toMin(b.end) + travel && toMin(b.start) < e + travel;

export interface Slot { date: string; start: string; end: string; partnerIds: string[] }
/**
 * 指定日の予約可能な枠。シフト内に作業時間が収まり、前後に移動時間を空けて他の予定と重ならない開始時刻を返す。
 * 同じ開始時刻に複数の提携先が空いていれば partnerIds にまとめる(取引先には提携先名を見せない)。
 */
export function slotsForDate(p: { date: string; durationMin: number; shifts: Shift[]; busy: Busy[]; settings: BookingSettings; exclude?: string[]; nowMin?: number }): Slot[] {
  const map = new Map<string, Set<string>>();
  for (const sh of p.shifts) {
    if (sh.deleted || sh.date !== p.date || p.exclude?.includes(sh.partnerId)) continue;
    const busy = p.busy.filter((b) => b.partnerId === sh.partnerId && b.date === p.date);
    for (let s = toMin(sh.start); s + p.durationMin <= toMin(sh.end); s += p.settings.slotMinutes) {
      if (p.nowMin != null && s < p.nowMin) continue;
      const e = s + p.durationMin;
      if (busy.some((b) => overlaps(s, e, b, p.settings.travelMinutes))) continue;
      const k = hhmm(s);
      (map.get(k) ?? map.set(k, new Set()).get(k)!).add(sh.partnerId);
    }
  }
  return [...map].sort(([a], [b]) => a.localeCompare(b)).map(([start, ids]) => ({ date: p.date, start, end: addMin(start, p.durationMin), partnerIds: [...ids].sort() }));
}

/** 受付期間(今日+leadDays 〜 今日+horizonDays)の日ごとの空き枠 */
export function availability(p: { today: string; nowMin: number; durationMin: number; shifts: Shift[]; busy: Busy[]; settings: BookingSettings }): Record<string, Slot[]> {
  const out: Record<string, Slot[]> = {};
  for (let i = p.settings.leadDays; i <= p.settings.horizonDays; i++) {
    const date = addDays(p.today, i);
    const slots = slotsForDate({ ...p, date, nowMin: i === 0 ? p.nowMin : undefined });
    if (slots.length > 0) out[date] = slots;
  }
  return out;
}

/** 受付期間内の日付か */
export const inWindow = (date: string, today: string, s: BookingSettings) => date >= addDays(today, s.leadDays) && date <= addDays(today, s.horizonDays);

/** 空いている提携先から1人選ぶ(その日の担当件数が少ない順、同数ならID順) */
export function pickPartner(candidates: string[], date: string, busy: Busy[]): string | undefined {
  return [...candidates].sort((a, b) => busy.filter((x) => x.partnerId === a && x.date === date).length - busy.filter((x) => x.partnerId === b && x.date === date).length || a.localeCompare(b))[0];
}

/** 施工メニューの作業時間(分) */
export const workMinutesOf = (item: { workMinutes?: number }, s: BookingSettings) => item.workMinutes && item.workMinutes > 0 ? item.workMinutes : s.defaultWorkMinutes;

/** シフト入力の検証(同じ提携先の同日シフトとの重複も禁止) */
export function validateShift(x: { date: string; start: string; end: string }, existing: Shift[]): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date)) return "日付が正しくありません";
  if (!/^\d{2}:\d{2}$/.test(x.start) || !/^\d{2}:\d{2}$/.test(x.end)) return "時刻が正しくありません";
  if (toMin(x.start) >= toMin(x.end)) return "終了時刻は開始時刻より後にしてください";
  if (existing.some((s) => !s.deleted && s.date === x.date && toMin(x.start) < toMin(s.end) && toMin(s.start) < toMin(x.end))) return `${x.date} に重なるシフトがすでにあります`;
  return null;
}

export function validateBookingSettings(s: BookingSettings): string | null {
  if (![15, 30, 60].includes(s.slotMinutes)) return "開始時刻の刻みは15・30・60分から選んでください";
  if (!Number.isInteger(s.travelMinutes) || s.travelMinutes < 0 || s.travelMinutes > 240) return "移動時間は0〜240分にしてください";
  if (!Number.isInteger(s.leadDays) || s.leadDays < 0 || s.leadDays > 30) return "受付開始は0〜30日後にしてください";
  if (!Number.isInteger(s.horizonDays) || s.horizonDays < s.leadDays || s.horizonDays > 180) return "受付期間は受付開始以降・180日以内にしてください";
  if (!Number.isInteger(s.defaultWorkMinutes) || s.defaultWorkMinutes < 30 || s.defaultWorkMinutes > 720) return "標準の作業時間は30〜720分にしてください";
  return null;
}

type R<T> = { ok: true; value: T } | { ok: false; error: string };
/**
 * 予約の可否を最終判定する(サーバー側で必ず再計算。画面の表示は信用しない)。
 * 空きがあれば終了時刻と、自動依頼する提携先(自動依頼オフなら undefined)を返す。
 */
export function decideBooking(p: { item: { kind: string; workMinutes?: number } | undefined; date: string; start: string; today: string; nowMin: number; shifts: Shift[]; busy: Busy[]; settings: BookingSettings }): R<{ end: string; partnerId?: string }> {
  if (!p.item || p.item.kind !== "service") return { ok: false, error: "施工メニューが正しくありません" };
  if (!/^\d{2}:\d{2}$/.test(p.start)) return { ok: false, error: "時間を選んでください" };
  if (!inWindow(p.date, p.today, p.settings)) return { ok: false, error: "受付期間外の日付です" };
  const dur = workMinutesOf(p.item, p.settings);
  const slot = slotsForDate({ date: p.date, durationMin: dur, shifts: p.shifts, busy: p.busy, settings: p.settings, nowMin: p.date === p.today ? p.nowMin : undefined }).find((s) => s.start === p.start);
  if (!slot) return { ok: false, error: "選んだ時間はちょうど埋まりました。別の時間を選んでください" };
  return { ok: true, value: { end: slot.end, partnerId: p.settings.autoAssign ? pickPartner(slot.partnerIds, p.date, p.busy) : undefined } };
}

/** 辞退されたとき、同じ日時に空いている別の提携先を探す(自動依頼オンのときのみ) */
export function reassignCandidate(o: Order, shifts: Shift[], orders: Order[], appointments: Appointment[], settings: BookingSettings): string | undefined {
  if (!settings.autoAssign || !o.date || !o.startTime || !o.endTime) return undefined;
  const busy = busyOf(orders.filter((x) => x.id !== o.id), appointments);
  const dur = toMin(o.endTime) - toMin(o.startTime);
  const slot = slotsForDate({ date: o.date, durationMin: dur, shifts, busy, settings, exclude: o.declinedBy }).find((s) => s.start === o.startTime);
  return slot ? pickPartner(slot.partnerIds, o.date, busy) : undefined;
}

/** 管理者が担当を決めるときの検証(シフト内・重複なし) */
export function checkAssign(p: { partnerId: string; date: string; start: string; durationMin: number; orderId: string; shifts: Shift[]; orders: Order[]; appointments: Appointment[]; settings: BookingSettings; force?: boolean }): R<{ end: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date) || !/^\d{2}:\d{2}$/.test(p.start)) return { ok: false, error: "日時が正しくありません" };
  const end = addMin(p.start, p.durationMin);
  if (p.force) return { ok: true, value: { end } };
  const busy = busyOf(p.orders.filter((o) => o.id !== p.orderId), p.appointments);
  const ok = slotsForDate({ date: p.date, durationMin: p.durationMin, shifts: p.shifts.filter((s) => s.partnerId === p.partnerId), busy, settings: { ...p.settings, slotMinutes: 5 } }).some((s) => s.start === p.start);
  return ok ? { ok: true, value: { end } } : { ok: false, error: "その時間はシフト外か、他の予定と重なっています（移動時間を含む）" };
}

import { APPOINTMENT_KIND } from "./domain";
/** 予定(商談など)の入力検証 */
export function validateAppointment(i: { ownerType: string; ownerId: string; kind: string; title: string; date: string; start?: string; end?: string }): string | null {
  if (!["admin", "partner"].includes(i.ownerType) || !i.ownerId) return "担当者を選んでください";
  if (!(i.kind in APPOINTMENT_KIND)) return "種類を選んでください";
  if (!i.title.trim() || i.title.length > 80) return "件名を80文字以内で入力してください";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date)) return "日付が正しくありません";
  if (!!i.start !== !!i.end) return "開始と終了の時刻は両方入力するか、両方空欄(終日)にしてください";
  if (i.start && i.end && (!/^\d{2}:\d{2}$/.test(i.start) || !/^\d{2}:\d{2}$/.test(i.end) || toMin(i.start) >= toMin(i.end))) return "終了時刻は開始時刻より後にしてください";
  return null;
}
