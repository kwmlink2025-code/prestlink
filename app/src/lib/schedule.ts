export interface Slot { assigneeId: string; date: string; start: string; end: string; status: "tentative" | "confirmed"; }
const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
/** 同一担当者・同日で、移動時間(分)を含めて重なる確定予定を返す */
export function findConflicts(existing: Slot[], cand: Slot, travelMin = 30): Slot[] {
  return existing.filter(
    (s) =>
      s.status === "confirmed" && s.assigneeId === cand.assigneeId && s.date === cand.date &&
      toMin(cand.start) < toMin(s.end) + travelMin && toMin(s.start) < toMin(cand.end) + travelMin,
  );
}
