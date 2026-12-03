import type { CalendarSync, GEvent } from "./types";
export type { CalendarSync, GEvent } from "./types";
export { orderToEvent, appointmentToEvent } from "./mapping";

/**
 * 試験モード: Googleへは送信せず、送るはずだった内容を記録するだけ(CLAUDE.md: 外部への実送信は承認まで行わない)。
 * 実接続(live)は Google Cloud の OAuth 設定と承認後に実装する(docs/25)。
 */
export function dryRunSync(log: { calendarId: string; action: "upsert" | "remove"; prestlinkId: string; ev?: GEvent }[] = []): CalendarSync & { log: typeof log } {
  return {
    mode: "dry-run", log,
    async upsert(calendarId, ev) { log.push({ calendarId, action: "upsert", prestlinkId: ev.extendedProperties.private.prestlinkId, ev }); return { eventId: `dry-${ev.extendedProperties.private.prestlinkId}` }; },
    async remove(calendarId, prestlinkId) { log.push({ calendarId, action: "remove", prestlinkId }); },
  };
}
export function calendarSync(): CalendarSync {
  if (process.env.GOOGLE_CALENDAR_MODE === "live") throw new Error("Googleカレンダーの実接続は未実装です(docs/25 参照)");
  return dryRunSync();
}
