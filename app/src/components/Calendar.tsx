"use client";
import Link from "next/link";
import { useState } from "react";
import { usePrefs } from "./PrefsProvider";
import { WD, addDays, addMonths, dow, fmtMD, fmtYM, fmtYMD, startOfMonth, startOfWeek, toMin } from "@/lib/dates";

export type CalView = "month" | "week" | "day" | "list";
export type CalKind = "service" | "product" | "meeting" | "shift";
export interface CalEvent {
  id: string;
  date: string; // YYYY-MM-DD
  start?: string; // HH:mm(未定なら省略)
  end?: string;
  title: string;
  sub?: string;
  href: string;
  kind: CalKind;
  statusLabel: string;
  tentative?: boolean; // 仮予定(未確定)
  conflict?: boolean; // 時間重複・移動時間不足
  cancelled?: boolean;
  done?: boolean;
  assigneeId?: string;
}
export interface Assignee { id: string; name: string }

const PALETTE = ["#60a5fa", "#34d399", "#fbbf24", "#c084fc", "#f472b6", "#22d3ee", "#fb923c", "#a3e635"];
const VIEWS: [CalView, string][] = [["month", "月"], ["week", "週"], ["day", "日"], ["list", "一覧"]];
const KIND_LABEL: Record<CalKind, string> = { service: "施工", product: "納品", meeting: "商談・予定", shift: "シフト" };

const byTime = (a: CalEvent, b: CalEvent) => (a.start ?? "99").localeCompare(b.start ?? "99");

/**
 * 予定カレンダー。月・週・日・一覧を切り替え、担当者・種別で絞り込める。
 * 予定を押すと詳細ページへ移動する。初期表示・週の始まり・時間帯は「表示設定」に従う。
 */
export function Calendar({ events, assignees = [], today, initialView, initialDate, kinds: kindsAvail = ["service", "product"], initialKinds, emptyText = "予定はありません", actions }: {
  events: CalEvent[]; assignees?: Assignee[]; today: string; initialView?: CalView; initialDate?: string; kinds?: CalKind[]; initialKinds?: CalKind[]; emptyText?: string; actions?: React.ReactNode;
}) {
  const { prefs } = usePrefs();
  const [view, setView] = useState<CalView>(initialView ?? prefs.calView);
  const [cur, setCur] = useState(initialDate ?? today);
  const [hidden, setHidden] = useState<string[]>([]);
  const [kinds, setKinds] = useState<string[]>(initialKinds ?? kindsAvail);
  const ws = prefs.weekStart;

  const color = (id?: string) => { const i = assignees.findIndex((a) => a.id === id); return i < 0 ? "#9ca3af" : PALETTE[i % PALETTE.length]; };
  const nameOf = (id?: string) => assignees.find((a) => a.id === id)?.name ?? "未割当";
  const visible = events.filter((e) => (prefs.showCancelled || !e.cancelled) && kinds.includes(e.kind) && !hidden.includes(e.assigneeId ?? "__none"));
  const on = (d: string) => visible.filter((e) => e.date === d).sort(byTime);

  const move = (n: number) => setCur(view === "month" || view === "list" ? addMonths(cur, n) : addDays(cur, view === "week" ? 7 * n : n));
  const openDay = (d: string) => { setCur(d); setView("day"); };
  const weekStartDate = startOfWeek(cur, ws);
  const title = view === "month" || view === "list" ? fmtYM(cur) : view === "week" ? `${fmtMD(weekStartDate)} 〜 ${fmtMD(addDays(weekStartDate, 6))}` : fmtYMD(cur);
  const unit = view === "month" || view === "list" ? "月" : view === "week" ? "週" : "日";
  const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const hasUnassigned = events.some((e) => !e.assigneeId && e.kind === "service");

  // ---- 予定1件の表示 ----
  const chip = (e: CalEvent, compact?: boolean) => (
    <Link key={e.id} href={e.href} title={`${e.start ?? "時間未定"} ${e.title}`}
      className={`block rounded-md border-l-4 px-2 py-1 text-left text-xs hover:brightness-125 ${e.kind === "shift" ? "bg-transparent text-muted" : "bg-surface2"} ${e.tentative ? "border-dashed" : ""} ${e.cancelled ? "line-through opacity-60" : ""} ${e.conflict ? "ring-1 ring-accent" : ""}`}
      style={{ borderLeftColor: color(e.assigneeId) }}>
      <div className="truncate"><span className="font-semibold">{e.kind === "shift" ? "🕘" : e.kind === "meeting" ? "🗓" : ""}{e.start ?? (e.kind === "product" ? "🛒納品" : e.kind === "meeting" ? "終日" : "時間未定")}</span> {e.title}</div>
      {!compact && <div className="truncate text-muted">{e.tentative ? "⏳仮 " : "✔ "}{e.conflict && "⚠重複 "}{e.statusLabel}{e.assigneeId ? ` ・ ${nameOf(e.assigneeId)}` : ""}</div>}
    </Link>
  );
  const row = (e: CalEvent) => (
    <Link key={e.id} href={e.href} className={`flex items-center gap-3 rounded-lg border border-line bg-surface p-3 hover:bg-surface2 ${e.conflict ? "border-accent" : ""} ${e.cancelled ? "opacity-60" : ""}`}>
      <span aria-hidden className={`h-10 w-1.5 shrink-0 rounded-full ${e.tentative ? "opacity-50" : ""}`} style={{ background: color(e.assigneeId) }} />
      <div className="w-16 shrink-0 text-sm"><div className="font-semibold">{e.start ?? (e.kind === "product" ? "納品" : e.kind === "meeting" ? "終日" : "時間未定")}</div>{e.end && <div className="text-xs text-muted">〜{e.end}</div>}</div>
      <div className="min-w-0 flex-1">
        <div className={`truncate font-semibold ${e.cancelled ? "line-through" : ""}`}>{e.title}</div>
        <div className="truncate text-xs text-muted">{KIND_LABEL[e.kind]} ・ {e.statusLabel}{e.assigneeId ? ` ・ ${nameOf(e.assigneeId)}` : e.kind === "service" ? " ・ 担当 未割当" : ""}{e.sub ? ` ・ ${e.sub}` : ""}</div>
        <div className="mt-0.5 flex flex-wrap gap-1 text-[11px]">
          {e.kind !== "shift" && <span className="rounded border border-line px-1">{e.tentative ? "⏳ 仮予定" : "✔ 確定"}</span>}
          {e.conflict && <span className="rounded border border-accent px-1 text-accent">⚠ 時間重複・移動時間不足</span>}
        </div>
      </div>
      <span aria-hidden className="text-muted">›</span>
    </Link>
  );

  // ---- 時間軸(週・日) ----
  const H = prefs.density === "compact" ? 40 : 52;
  const hours = Array.from({ length: prefs.dayEnd - prefs.dayStart }, (_, i) => prefs.dayStart + i);
  const timeGrid = (days: string[]) => (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface">
      <div className="grid min-w-full" style={{ gridTemplateColumns: `3.25rem repeat(${days.length}, minmax(${days.length > 1 ? "7.5rem" : "0"},1fr))` }}>
        <div className="sticky left-0 border-b border-line bg-surface" />
        {days.map((d) => (
          <button key={d} type="button" onClick={() => openDay(d)} className={`min-h-11 border-b border-l border-line px-1 text-sm ${d === today ? "bg-surface2 font-bold" : ""} ${dow(d) === 0 ? "text-sun" : dow(d) === 6 ? "text-sat" : ""}`}>
            {fmtMD(d)}{d === today && <span className="ml-1 rounded bg-accent px-1 text-[10px] text-white">今日</span>}
          </button>
        ))}
        <div className="sticky left-0 border-b border-line bg-surface p-1 text-[10px] text-muted">時間未定</div>
        {days.map((d) => (
          <div key={d} className="grid grid-cols-1 gap-1 border-b border-l border-line p-1">{on(d).filter((e) => !e.start).map((e) => chip(e, true))}</div>
        ))}
        <div className="sticky left-0 bg-surface">
          {hours.map((h) => <div key={h} style={{ height: H }} className="border-b border-line/50 pr-1 text-right text-[10px] text-muted">{h}:00</div>)}
        </div>
        {days.map((d) => {
          const timed = on(d).filter((e) => e.start && e.kind !== "shift");
          const bands = on(d).filter((e) => e.start && e.kind === "shift"); // シフトは背景の帯で表示
          const lanes: string[] = []; // 各レーンの最終終了時刻
          const placed = timed.map((e) => {
            const s = toMin(e.start!), en = e.end ? toMin(e.end) : s + 60;
            let lane = lanes.findIndex((last) => toMin(last) <= s);
            if (lane < 0) { lane = lanes.length; lanes.push(e.end ?? e.start!); } else lanes[lane] = e.end ?? e.start!;
            return { e, s, en, lane };
          });
          const n = Math.max(1, lanes.length);
          return (
            <div key={d} className={`relative border-l border-line ${d === today ? "bg-surface2/40" : ""}`} style={{ height: H * hours.length }}>
              {hours.map((h, i) => <div key={h} className="absolute inset-x-0 border-b border-line/50" style={{ top: H * (i + 1) - 1 }} />)}
              {bands.map((e, i) => {
                const top = Math.max(0, ((toMin(e.start!) - prefs.dayStart * 60) / 60) * H), bottom = Math.min(H * hours.length, ((toMin(e.end ?? e.start!) - prefs.dayStart * 60) / 60) * H);
                if (bottom <= top) return null;
                const w = 100 / Math.max(1, bands.length);
                return <Link key={e.id} href={e.href} title={`シフト ${e.start}–${e.end} ${e.title}`} className="absolute border-l-2 border-dashed bg-surface2/40" style={{ top, height: bottom - top, left: `${i * w}%`, width: `${w}%`, borderLeftColor: color(e.assigneeId) }}><span className="sr-only">シフト {e.start}–{e.end}</span></Link>;
              })}
              {placed.map(({ e, s, en, lane }) => {
                const top = Math.max(0, ((s - prefs.dayStart * 60) / 60) * H);
                const bottom = Math.min(H * hours.length, ((en - prefs.dayStart * 60) / 60) * H);
                if (bottom <= 0 || top >= H * hours.length) return null;
                return (
                  <div key={e.id} className="absolute p-0.5" style={{ top, height: Math.max(bottom - top, 28), left: `${(lane / n) * 100}%`, width: `${100 / n}%` }}>
                    <Link href={e.href} className={`flex h-full flex-col overflow-hidden rounded-md border-l-4 px-1.5 ${e.kind === "shift" ? "bg-transparent text-muted opacity-70" : "bg-surface2"} py-1 text-[11px] leading-tight hover:brightness-125 ${e.tentative ? "border-dashed opacity-80" : ""} ${e.conflict ? "ring-1 ring-accent" : ""} ${e.cancelled ? "line-through opacity-50" : ""}`} style={{ borderLeftColor: color(e.assigneeId) }}>
                      <span className="font-semibold">{e.start}{e.end && `–${e.end}`}</span>
                      <span className="truncate">{e.title}</span>
                      <span className="truncate text-muted">{e.tentative ? "⏳仮" : "✔確定"}{e.conflict && " ⚠重複"}{e.assigneeId ? ` ${nameOf(e.assigneeId)}` : ""}</span>
                    </Link>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );

  // ---- 月 ----
  const monthView = () => {
    const first = startOfWeek(startOfMonth(cur), ws);
    const weeks = Math.ceil(((dow(startOfMonth(cur)) - ws + 7) % 7 + Number(addDays(addMonths(cur, 1), -1).slice(8))) / 7);
    const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i));
    const month = cur.slice(0, 7);
    return (
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <div className="grid grid-cols-7 border-b border-line text-center text-xs text-muted">
          {Array.from({ length: 7 }, (_, i) => (i + ws) % 7).map((w) => <div key={w} className={`py-1 ${w === 0 ? "text-sun" : w === 6 ? "text-sat" : ""}`}>{WD[w]}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const list = on(d);
            const out = d.slice(0, 7) !== month;
            const dayCls = dow(d) === 0 ? "text-sun" : dow(d) === 6 ? "text-sat" : "";
            const warn = list.some((e) => e.conflict);
            return (
              <div key={d} className={`min-h-16 border-b border-r border-line md:min-h-28 ${out ? "bg-bg/60 text-muted" : ""} ${d === today ? "bg-surface2" : ""}`}>
                {/* スマホ: セル全体を押すとその日の表示へ */}
                <button type="button" onClick={() => openDay(d)} aria-label={`${fmtMD(d)} 予定${list.length}件`} className="flex h-full min-h-16 w-full flex-col items-center gap-1 p-1 md:hidden">
                  <span className={`text-sm ${dayCls} ${d === today ? "rounded-full bg-accent px-1.5 font-bold text-white" : ""}`}>{Number(d.slice(8))}</span>
                  {list.length > 0 && <span className={`rounded px-1 text-[10px] ${warn ? "border border-accent text-accent" : "bg-surface2 text-fg"}`}>{warn && "⚠"}{list.length}件</span>}
                  <span className="flex flex-wrap justify-center gap-0.5" aria-hidden>{list.slice(0, 4).map((e) => <span key={e.id} className="h-1.5 w-1.5 rounded-full" style={{ background: color(e.assigneeId) }} />)}</span>
                </button>
                {/* PC・タブレット: 予定を直接表示 */}
                <div className="hidden h-full flex-col gap-1 p-1 md:flex">
                  <button type="button" onClick={() => openDay(d)} className={`self-start rounded px-1 text-sm hover:bg-surface2 ${dayCls} ${d === today ? "bg-accent font-bold text-white" : ""}`}>{Number(d.slice(8))}{d === today && <span className="ml-1 text-[10px]">今日</span>}</button>
                  {list.slice(0, 3).map((e) => chip(e, true))}
                  {list.length > 3 && <button type="button" onClick={() => openDay(d)} className="text-left text-xs text-silver underline">ほか{list.length - 3}件</button>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // ---- 週(スマホは日ごとの一覧、PCは時間軸) ----
  const weekView = () => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(weekStartDate, i));
    return (
      <>
        <div className="grid grid-cols-1 gap-3 md:hidden">
          {days.map((d) => (
            <section key={d}>
              <button type="button" onClick={() => openDay(d)} className={`mb-1 flex min-h-10 items-center gap-2 text-sm font-semibold ${dow(d) === 0 ? "text-sun" : dow(d) === 6 ? "text-sat" : ""}`}>
                {fmtMD(d)}{d === today && <span className="rounded bg-accent px-1 text-[10px] text-white">今日</span>}<span className="text-xs font-normal text-muted">{on(d).length}件</span>
              </button>
              <div className="grid grid-cols-1 gap-2">{on(d).length === 0 ? <p className="pl-1 text-xs text-muted">予定なし</p> : on(d).map((e) => row(e))}</div>
            </section>
          ))}
        </div>
        <div className="hidden md:block">{timeGrid(days)}</div>
      </>
    );
  };

  const listView = () => {
    const month = cur.slice(0, 7);
    const ds = [...new Set(visible.filter((e) => e.date.startsWith(month)).map((e) => e.date))].sort();
    if (ds.length === 0) return <p className="rounded-xl border border-line bg-surface p-6 text-center text-sm text-muted">{fmtYM(cur)}の{emptyText}</p>;
    return (
      <div className="grid grid-cols-1 gap-4">
        {ds.map((d) => (
          <section key={d}>
            <h4 className={`mb-1 text-sm font-semibold ${d === today ? "text-fg" : "text-silver"}`}>{fmtMD(d)}{d === today && <span className="ml-1 rounded bg-accent px-1 text-[10px] text-white">今日</span>}</h4>
            <div className="grid grid-cols-1 gap-2">{on(d).map((e) => row(e))}</div>
          </section>
        ))}
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 gap-3">
      {/* 表示の切り替え */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="表示の切り替え" className="grid grid-cols-4 rounded-lg border border-line bg-surface p-0.5">
          {VIEWS.map(([v, t]) => (
            <button key={v} role="tab" type="button" aria-selected={view === v} onClick={() => setView(v)} className={`min-h-10 min-w-14 rounded-md px-3 text-sm ${view === v ? "bg-surface2 font-bold text-fg" : "text-muted"}`}>{t}</button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => move(-1)} className="min-h-10 rounded-md border border-line px-3 text-sm" aria-label={`前の${unit}`}>‹ 前の{unit}</button>
          <button type="button" onClick={() => setCur(today)} className="min-h-10 rounded-md border border-line px-3 text-sm">今日</button>
          <button type="button" onClick={() => move(1)} className="min-h-10 rounded-md border border-line px-3 text-sm" aria-label={`次の${unit}`}>次の{unit} ›</button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-lg font-bold" aria-live="polite">{title}</h3>{actions}</div>

      {/* 絞り込み */}
      {(assignees.length > 0 || kindsAvail.length > 1) && (
        <details className="rounded-lg border border-line bg-surface" open>
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm">絞り込み<span className="ml-2 text-xs text-muted">（押した項目の表示/非表示を切り替え）</span></summary>
          <div className="grid grid-cols-1 gap-2 px-3 pb-3">
            {assignees.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-xs text-muted">担当</span>
                {[...assignees, ...(hasUnassigned ? [{ id: "__none", name: "未割当" }] : [])].map((a) => {
                  const shown = !hidden.includes(a.id);
                  return (
                    <button key={a.id} type="button" aria-pressed={shown} onClick={() => setHidden(toggle(hidden, a.id))} className={`flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm ${shown ? "border-silver text-fg" : "border-line text-muted line-through"}`}>
                      <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: a.id === "__none" ? "#9ca3af" : color(a.id) }} />{a.name}
                    </button>
                  );
                })}
              </div>
            )}
            {kindsAvail.length > 1 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-xs text-muted">種別</span>
                {kindsAvail.map((k) => {
                  const shown = kinds.includes(k);
                  return <button key={k} type="button" aria-pressed={shown} onClick={() => setKinds(toggle(kinds, k))} className={`min-h-10 rounded-full border px-3 text-sm ${shown ? "border-silver text-fg" : "border-line text-muted line-through"}`}>{shown && "✔ "}{KIND_LABEL[k]}</button>;
                })}
              </div>
            )}
            <p className="text-[11px] text-muted">凡例: 左の色＝担当者 ／ ✔ 確定 ／ ⏳ 仮予定(点線) ／ 🗓 商談など ／ 🕘 シフト(受付できる時間) ／ ⚠ 時間重複・移動時間不足（赤枠）。週の始まりや時間帯は「⚙ 表示設定」で変更できます。</p>
          </div>
        </details>
      )}

      {view === "month" && monthView()}
      {view === "week" && weekView()}
      {view === "day" && (
        <div className="grid grid-cols-1 gap-3">
          {on(cur).length === 0 ? <p className="rounded-xl border border-line bg-surface p-4 text-center text-sm text-muted">{emptyText}</p> : <div className="grid grid-cols-1 gap-2">{on(cur).map((e) => row(e))}</div>}
          {timeGrid([cur])}
        </div>
      )}
      {view === "list" && listView()}
    </div>
  );
}
