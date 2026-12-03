import type { Appointment, Order } from "@/lib/domain";
import { APPOINTMENT_KIND, STATUS_LABEL } from "@/lib/domain";
import { addDays } from "@/lib/dates";
import type { GEvent } from "./types";

const when = (date: string, start?: string, end?: string): Pick<GEvent, "start" | "end"> =>
  start && end
    ? { start: { dateTime: `${date}T${start}:00+09:00`, timeZone: "Asia/Tokyo" }, end: { dateTime: `${date}T${end}:00+09:00`, timeZone: "Asia/Tokyo" } }
    : { start: { date }, end: { date: addDays(date, 1) } }; // 終日(終了日は翌日を指定するのがGoogleの仕様)

/** 施工をGoogleカレンダーの予定に変換。金額・取引先の価格は書き込まない(カレンダーは共有されやすいため)。 */
export function orderToEvent(o: Order, opts: { customerName: string; menuName: string }): GEvent | null {
  if (o.kind !== "service" || !o.date) return null;
  return {
    summary: `施工 ${o.vehicle ?? ""}（${opts.customerName}）`,
    location: o.place,
    description: [`${opts.menuName}`, `案件番号 ${o.no}`, `状態 ${STATUS_LABEL[o.status]}`, o.note ? `備考 ${o.note}` : ""].filter(Boolean).join("\n"),
    ...when(o.date, o.startTime, o.endTime),
    status: o.status === "cancelled" ? "cancelled" : o.assignment === "approved" ? "confirmed" : "tentative",
    extendedProperties: { private: { prestlinkId: o.id, prestlinkKind: "order" } },
  };
}
export function appointmentToEvent(a: Appointment): GEvent {
  return {
    summary: `${APPOINTMENT_KIND[a.kind]}：${a.title}`, location: a.place, description: a.note,
    ...when(a.date, a.start, a.end),
    status: a.status === "cancelled" ? "cancelled" : "confirmed",
    extendedProperties: { private: { prestlinkId: a.id, prestlinkKind: "appointment" } },
  };
}
