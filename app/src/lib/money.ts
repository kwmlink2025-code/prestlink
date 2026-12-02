export type Rounding = "floor" | "round" | "ceil";
export function roundYen(v: number, mode: Rounding = "floor"): number {
  return Math[mode](v);
}
export const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
/** 税抜→税額（端数処理は設定） */
export function taxOf(net: number, ratePct: number, mode: Rounding = "floor") {
  return roundYen((net * ratePct) / 100, mode);
}

/** 表示用: ISO日時 → Asia/Tokyo の "YYYY-MM-DD HH:mm" */
export function jst(iso: string): string {
  const p = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  return p; // sv-SE は "YYYY-MM-DD HH:mm"
}
export const jstDate = (iso: string) => jst(iso).slice(0, 10);
