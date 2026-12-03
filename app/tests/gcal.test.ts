import { describe, it, expect } from "vitest";
import { orderToEvent, appointmentToEvent, dryRunSync } from "../src/integrations/google-calendar";
import type { Order } from "../src/lib/domain";

const o = { id: "1001", no: "AOK-2026-01001", kind: "service", customerId: "c1", branchName: "横浜店", channel: "app", status: "confirmed", assignment: "approved", vehicle: "プリウス", date: "2026-12-10", startTime: "10:00", endTime: "13:00", lines: [{ itemId: "s1", qty: 1, deliveredQty: 0, unitPrice: 36000, listPrice: 60000, appliedRule: "r2", taxRate: 10 }], invoiced: false, paid: false } as Order;

describe("Googleカレンダー変換(試験モード)", () => {
  it("施工は日本時間の日時で、金額を含めずに変換", () => {
    const ev = orderToEvent(o, { customerName: "青木自動車", menuName: "ウルトラコート" })!;
    expect(ev.start).toEqual({ dateTime: "2026-12-10T10:00:00+09:00", timeZone: "Asia/Tokyo" });
    expect(ev.status).toBe("confirmed");
    expect(JSON.stringify(ev)).not.toContain("36000");
  });
  it("時間未定の予定は終日(終了日は翌日)", () => {
    const ev = appointmentToEvent({ id: "a", ownerType: "admin", ownerId: "admin", kind: "meeting", title: "商談", date: "2026-12-31", status: "planned", createdAt: "", updatedAt: "" });
    expect(ev.start).toEqual({ date: "2026-12-31" });
    expect(ev.end).toEqual({ date: "2027-01-01" });
  });
  it("試験モードは送信せず記録のみ", async () => {
    const s = dryRunSync();
    await s.upsert("primary", orderToEvent(o, { customerName: "x", menuName: "y" })!);
    expect(s.mode).toBe("dry-run");
    expect(s.log[0].prestlinkId).toBe("1001");
  });
});
