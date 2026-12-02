// 利用者ごとの表示設定(この端末のCookieに保存)。業務データには影響しない。
export interface Prefs {
  textSize: "md" | "lg" | "xl";
  density: "comfortable" | "compact";
  contrast: "normal" | "high";
  calView: "month" | "week" | "day" | "list";
  weekStart: 0 | 1;
  dayStart: number; // カレンダーの表示開始時刻(時)
  dayEnd: number; // 表示終了時刻(時)
  showCancelled: boolean;
}
export const PREFS_COOKIE = "pl_prefs";
export const DEFAULT_PREFS: Prefs = { textSize: "md", density: "comfortable", contrast: "normal", calView: "month", weekStart: 1, dayStart: 8, dayEnd: 20, showCancelled: false };

const pick = <T,>(v: unknown, allowed: readonly T[], def: T): T => (allowed.includes(v as T) ? (v as T) : def);
/** Cookie値を検証して読み込む(不正値は既定値に置き換え) */
export function parsePrefs(raw?: string): Prefs {
  let o: Record<string, unknown> = {};
  try { if (raw) o = JSON.parse(decodeURIComponent(raw)); } catch { o = {}; }
  const D = DEFAULT_PREFS;
  const hour = (v: unknown, def: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 24 ? (v as number) : def);
  let dayStart = hour(o.dayStart, D.dayStart), dayEnd = hour(o.dayEnd, D.dayEnd);
  if (dayEnd <= dayStart) { dayStart = D.dayStart; dayEnd = D.dayEnd; }
  return {
    textSize: pick(o.textSize, ["md", "lg", "xl"] as const, D.textSize),
    density: pick(o.density, ["comfortable", "compact"] as const, D.density),
    contrast: pick(o.contrast, ["normal", "high"] as const, D.contrast),
    calView: pick(o.calView, ["month", "week", "day", "list"] as const, D.calView),
    weekStart: pick(o.weekStart, [0, 1] as const, D.weekStart),
    dayStart, dayEnd,
    showCancelled: typeof o.showCancelled === "boolean" ? o.showCancelled : D.showCancelled,
  };
}
