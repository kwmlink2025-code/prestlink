// 日付は "YYYY-MM-DD" 文字列で扱う(タイムゾーンのずれを防ぐため、計算はUTC基準の暦日で行う)。表示・「今日」は Asia/Tokyo。
export const WD = ["日", "月", "火", "水", "木", "金", "土"] as const;

/** 日本時間の今日 */
export const todayJST = (now: Date = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(now);
/** 日本時間の今月 "YYYY-MM" */
export const monthJST = (now: Date = new Date()) => todayJST(now).slice(0, 7);
/** 日本時間の今月末日 */
export const endOfMonthJST = (now: Date = new Date()) => addDays(addMonths(startOfMonth(todayJST(now)), 1), -1);

const d0 = (d: string) => new Date(`${d}T00:00:00Z`);
export const addDays = (d: string, n: number) => { const t = d0(d); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
export const addMonths = (d: string, n: number) => { const t = d0(startOfMonth(d)); t.setUTCMonth(t.getUTCMonth() + n); return t.toISOString().slice(0, 10); };
export const startOfMonth = (d: string) => `${d.slice(0, 7)}-01`;
export const dow = (d: string) => d0(d).getUTCDay();
/** weekStart: 0=日曜始まり 1=月曜始まり */
export const startOfWeek = (d: string, weekStart: 0 | 1 = 0) => addDays(d, -((dow(d) - weekStart + 7) % 7));
export const fmtMD = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}(${WD[dow(d)]})`;
export const fmtYM = (d: string) => `${d.slice(0, 4)}年${Number(d.slice(5, 7))}月`;
export const fmtYMD = (d: string) => `${d.slice(0, 4)}年${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日(${WD[dow(d)]})`;
export const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); };
/** 今日から見た相対表現(今日/明日/昨日/n日後) */
export function relDay(d: string, today: string) {
  const diff = Math.round((d0(d).getTime() - d0(today).getTime()) / 864e5);
  if (diff === 0) return "今日";
  if (diff === 1) return "明日";
  if (diff === -1) return "昨日";
  return diff > 0 ? `${diff}日後` : `${-diff}日前`;
}
/** 日本時間の現在時刻(0時からの分) */
export const nowMinJST = (now: Date = new Date()) => { const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit", hour12: false }).format(now).split(":").map(Number); return (h % 24) * 60 + m; };

/** 日本時間の現在日時(datetime-local 入力の初期値用): YYYY-MM-DDTHH:mm */
export const nowLocalJST = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 16);
