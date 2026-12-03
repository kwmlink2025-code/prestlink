import { describe, it, expect } from "vitest";
import { r } from "./helper";
import { slotsForDate, busyOf, decideBooking, DEFAULT_BOOKING, validateShift, pickPartner, validateAppointment } from "../src/lib/booking";
import { addDays, todayJST } from "../src/lib/dates";
import type { Shift } from "../src/lib/domain";

const S = DEFAULT_BOOKING;
const sh = (partnerId: string, date: string, start = "09:00", end = "18:00"): Shift => ({ id: `${partnerId}${date}${start}`, partnerId, date, start, end, createdAt: "" });

describe("予約枠の計算(純粋関数)", () => {
  const d = "2030-01-07";
  it("シフト内に作業時間が収まる開始時刻だけを返す", () => {
    const slots = slotsForDate({ date: d, durationMin: 180, shifts: [sh("B", d)], busy: [], settings: S });
    expect(slots[0].start).toBe("09:00");
    expect(slots.at(-1)!.start).toBe("15:00"); // 15:00+3h=18:00
  });
  it("既存予定と移動時間(前後30分)は除外", () => {
    const slots = slotsForDate({ date: d, durationMin: 60, shifts: [sh("B", d)], busy: [{ partnerId: "B", date: d, start: "12:00", end: "13:00" }], settings: S });
    const starts = slots.map((s) => s.start);
    expect(starts).toContain("10:30"); // 11:30終了→30分空けて12:00
    expect(starts).not.toContain("11:00");
    expect(starts).not.toContain("13:00");
    expect(starts).toContain("13:30");
  });
  it("複数の提携先が空いていれば同じ枠にまとめ、担当件数の少ない人を選ぶ", () => {
    const slots = slotsForDate({ date: d, durationMin: 60, shifts: [sh("B", d), sh("C", d)], busy: [], settings: S });
    expect(slots[0].partnerIds).toEqual(["B", "C"]);
    expect(pickPartner(["B", "C"], d, [{ partnerId: "B", date: d, start: "16:00", end: "17:00" }])).toBe("C");
  });
  it("受付期間外・枠外は申し込めない", () => {
    const base = { item: { kind: "service", workMinutes: 60 }, today: "2030-01-06", nowMin: 0, shifts: [sh("B", d)], busy: [], settings: S };
    expect(decideBooking({ ...base, date: d, start: "09:00" }).ok).toBe(true);
    expect(decideBooking({ ...base, date: "2030-01-06", start: "09:00" }).ok).toBe(false); // 当日は受付外(leadDays=1)
    expect(decideBooking({ ...base, date: d, start: "17:30" }).ok).toBe(false); // シフト外
  });
  it("シフトの重複・時刻の逆転は拒否", () => {
    expect(validateShift({ date: d, start: "10:00", end: "09:00" }, [])).not.toBeNull();
    expect(validateShift({ date: d, start: "17:00", end: "20:00" }, [sh("B", d)])).not.toBeNull();
    expect(validateShift({ date: d, start: "18:00", end: "20:00" }, [sh("B", d)])).toBeNull();
  });
  it("予定の入力検証", () => {
    expect(validateAppointment({ ownerType: "admin", ownerId: "admin", kind: "meeting", title: "商談", date: d, start: "10:00", end: "11:00" })).toBeNull();
    expect(validateAppointment({ ownerType: "admin", ownerId: "admin", kind: "meeting", title: "", date: d })).not.toBeNull();
    expect(validateAppointment({ ownerType: "admin", ownerId: "admin", kind: "meeting", title: "x", date: d, start: "10:00" })).not.toBeNull();
  });
});

describe("予約・シフト・予定(リポジトリ)", () => {
  const today = todayJST();
  // シードのシフトがある平日(B・C・Dが出勤)を選ぶ
  const day = Array.from({ length: 14 }, (_, i) => addDays(today, i + 5)).find((x) => { const w = new Date(`${x}T00:00:00Z`).getUTCDay(); return w >= 1 && w <= 5; })!;
  const base = { customerId: "c1", branchName: "横浜店", itemId: "s1", vehicle: "テスト車", plate: "", date: day, today, nowMin: 0 };
  let firstId = "";

  it("空き枠から申し込むと自動で提携先に依頼され、同じキーの再送は同じ申込を返す", async () => {
    const a = await r.bookService({ ...base, start: "09:00", requestKey: "book-key-0001" });
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    firstId = a.value.id;
    expect(a.value.status).toBe("pending_approval");
    expect(a.value.endTime).toBe("12:00");
    expect(a.value.feeSnapshot).toBe(14000);
    const again = await r.bookService({ ...base, start: "09:00", requestKey: "book-key-0001" });
    expect(again.ok && again.value.id).toBe(firstId);
  });
  it("同じ時間を全員分埋めると、それ以上は申し込めない(二重予約防止)", async () => {
    const results = [];
    for (let k = 2; k <= 5; k++) results.push(await r.bookService({ ...base, start: "10:00", requestKey: `book-key-000${k}` }));
    const okCount = results.filter((x) => x.ok).length;
    expect(okCount).toBeGreaterThan(0);
    expect(results.at(-1)!.ok).toBe(false);
  });
  it("辞退されると、同じ日時に空いている別の提携先へ自動で再依頼する", async () => {
    const before = { ...(await r.order(firstId))! }; // メモリ実装は同じ参照を返すため複製
    await r.respondAssignment(firstId, "declined");
    const after = (await r.order(firstId))!;
    expect(after.declinedBy).toContain(before.partnerId);
    if (after.partnerId) { expect(after.partnerId).not.toBe(before.partnerId); expect(after.status).toBe("pending_approval"); }
    else expect(after.status).toBe("scheduling");
  });
  it("提携先の予定(私用)がある時間は予約枠から外れる", async () => {
    const ap = await r.saveAppointment({ ownerType: "partner", ownerId: "D", kind: "private", title: "不在", date: day, start: "14:00", end: "19:00" });
    expect(ap.ok).toBe(true);
    const shifts = await r.shifts({ from: day, to: day });
    const busy = busyOf(await r.orders(), await r.appointments());
    const slots = slotsForDate({ date: day, durationMin: 60, shifts, busy, settings: await r.bookingSettings() });
    expect(slots.filter((s) => s.start >= "14:00").every((s) => !s.partnerIds.includes("D"))).toBe(true);
  });
  it("シフトの登録・重複拒否・本人以外は削除不可", async () => {
    const far = addDays(today, 40);
    expect((await r.addShifts("B", [{ date: far, start: "09:00", end: "12:00" }])).ok).toBe(true);
    expect((await r.addShifts("B", [{ date: far, start: "11:00", end: "13:00" }])).ok).toBe(false);
    const s = (await r.shifts({ partnerId: "B", from: far, to: far }))[0];
    expect((await r.deleteShift(s.id, "C")).ok).toBe(false);
    expect((await r.deleteShift(s.id, "B")).ok).toBe(true);
    expect(await r.shifts({ partnerId: "B", from: far, to: far })).toEqual([]);
  });
  it("管理者の担当割当: シフト外は拒否、強制指定は可", async () => {
    const far = addDays(today, 41);
    expect((await r.assignService("1003", "B", far, "09:00")).ok).toBe(false);
    const f = await r.assignService("1003", "B", far, "09:00", true);
    expect(f.ok && f.value.status).toBe("pending_approval");
  });
  it("予約設定の検証", async () => {
    expect((await r.saveBookingSettings({ ...DEFAULT_BOOKING, slotMinutes: 7 }, "test")).ok).toBe(false);
    expect((await r.saveBookingSettings({ ...DEFAULT_BOOKING }, "test")).ok).toBe(true);
  });
});
