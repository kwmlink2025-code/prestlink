"use client";
import { useState } from "react";
import { WD, addDays, dow, fmtMD, startOfWeek } from "@/lib/dates";
import { addMin } from "@/lib/booking";
import { input } from "./ui";

export interface MenuOption { id: string; name: string; price: string; minutes: number }

/**
 * 施工依頼の日時選び。①メニュー → ②空いている日 → ③空いている時間 の順に選ぶ。
 * 空き枠が合わない場合は「日時を相談する」に切り替えて希望日だけ送れる。
 * 表示は目安で、送信時にサーバーで空きを再確認する。
 */
export function BookingPicker({ menus, avail, today, firstDate, lastDate }: { menus: MenuOption[]; avail: Record<string, Record<string, string[]>>; today: string; firstDate: string; lastDate: string }) {
  const [itemId, setItemId] = useState(menus[0]?.id ?? "");
  const [mode, setMode] = useState<"book" | "consult">("book");
  const [date, setDate] = useState("");
  const [start, setStart] = useState("");
  const [opts, setOpts] = useState<string[]>([]);
  const menu = menus.find((m) => m.id === itemId);
  const days = avail[itemId] ?? {};
  const hasAny = Object.keys(days).length > 0;
  const weeks: string[][] = [];
  for (let d = startOfWeek(firstDate, 1); d <= lastDate; d = addDays(d, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
  const pickMenu = (id: string) => { setItemId(id); setDate(""); setStart(""); setOpts((o) => o.filter((x) => x !== id)); };
  const step = "flex items-center gap-2 text-sm font-semibold";
  const num = (n: number) => <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs text-white">{n}</span>;

  return (
    <div className="grid grid-cols-1 gap-5">
      <input type="hidden" name="itemId" value={itemId} />
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="date" value={mode === "book" ? date : ""} />
      <input type="hidden" name="start" value={mode === "book" ? start : ""} />

      <fieldset className="grid grid-cols-1 gap-2">
        <legend className={`${step} mb-2`}>{num(1)}施工メニューを選ぶ（御社価格・税抜）</legend>
        {menus.map((m) => (
          <button key={m.id} type="button" aria-pressed={itemId === m.id} onClick={() => pickMenu(m.id)}
            className={`flex min-h-14 items-center justify-between gap-2 rounded-lg border-2 px-3 text-left ${itemId === m.id ? "border-accent bg-surface2" : "border-line bg-surface"}`}>
            <span><span className="font-semibold">{itemId === m.id && "✔ "}{m.name}</span><span className="block text-xs text-muted">作業時間 約{Math.round(m.minutes / 6) / 10}時間</span></span>
            <span className="font-bold">{m.price}</span>
          </button>
        ))}
      </fieldset>

      {menus.length > 1 && (
        <fieldset className="grid grid-cols-1 gap-2">
          <legend className={`${step} mb-2`}>追加オプション <span className="text-xs font-normal text-muted">（任意・ほかの施工を一緒に依頼）</span></legend>
          {menus.filter((m) => m.id !== itemId).map((m) => (
            <label key={m.id} className="flex min-h-12 items-center gap-3 rounded-lg border border-line bg-surface px-3 text-sm">
              <input type="checkbox" name="optionIds" value={m.id} checked={opts.includes(m.id)} onChange={(e) => setOpts((o) => e.target.checked ? [...o, m.id] : o.filter((x) => x !== m.id))} className="h-5 w-5" />
              <span className="flex-1">{m.name}</span><span className="font-semibold">＋{m.price}</span>
            </label>
          ))}
          <p className="text-xs text-muted">オプションの作業時間は予約枠の計算に含まれません。長くなる場合は特記事項にご記入ください。</p>
        </fieldset>
      )}

      <div role="tablist" aria-label="日時の決め方" className="grid grid-cols-2 rounded-lg border border-line bg-surface p-0.5">
        {([["book", "空いている枠から予約"], ["consult", "日時を相談する"]] as const).map(([k, t]) => (
          <button key={k} role="tab" type="button" aria-selected={mode === k} onClick={() => setMode(k)} className={`min-h-11 rounded-md text-sm ${mode === k ? "bg-surface2 font-bold" : "text-muted"}`}>{t}</button>
        ))}
      </div>

      {mode === "book" ? (
        <>
          <fieldset>
            <legend className={`${step} mb-2`}>{num(2)}日付を選ぶ <span className="text-xs font-normal text-muted">（○ 空きあり ／ × 空きなし）</span></legend>
            {!hasAny ? (
              <p className="rounded-lg border border-line bg-surface p-3 text-sm text-muted">受付期間（{fmtMD(firstDate)}〜{fmtMD(lastDate)}）に空いている枠がありません。「日時を相談する」から希望日をお送りください。</p>
            ) : (
              <div className="overflow-hidden rounded-lg border border-line bg-surface">
                <div className="grid grid-cols-7 border-b border-line text-center text-xs text-muted">{[1, 2, 3, 4, 5, 6, 0].map((w) => <div key={w} className={`py-1 ${w === 0 ? "text-sun" : w === 6 ? "text-sat" : ""}`}>{WD[w]}</div>)}</div>
                {weeks.map((wk) => (
                  <div key={wk[0]} className="grid grid-cols-7">
                    {wk.map((d) => {
                      const n = days[d]?.length ?? 0, inRange = d >= firstDate && d <= lastDate, sel = d === date;
                      return (
                        <button key={d} type="button" disabled={!n} onClick={() => { setDate(d); setStart(""); }} aria-pressed={sel}
                          aria-label={`${fmtMD(d)} ${n ? `空き${n}枠` : "空きなし"}`}
                          className={`flex min-h-14 flex-col items-center justify-center border-b border-r border-line text-sm disabled:cursor-not-allowed ${sel ? "bg-accent font-bold text-white" : n ? "hover:bg-surface2" : "text-muted opacity-50"}`}>
                          <span className={!sel && dow(d) === 0 ? "text-sun" : !sel && dow(d) === 6 ? "text-sat" : ""}>{Number(d.slice(8)) === 1 || d === wk[0] && weeks[0] === wk ? `${Number(d.slice(5, 7))}/` : ""}{Number(d.slice(8))}</span>
                          <span className="text-[11px]">{!inRange ? "" : n ? "○" : "×"}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </fieldset>
          {date && (
            <fieldset>
              <legend className={`${step} mb-2`}>{num(3)}開始時間を選ぶ（{fmtMD(date)}）</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(days[date] ?? []).map((t) => (
                  <button key={t} type="button" aria-pressed={start === t} onClick={() => setStart(t)}
                    className={`min-h-12 rounded-lg border-2 text-sm ${start === t ? "border-accent bg-surface2 font-bold" : "border-line bg-surface"}`}>
                    {start === t && "✔ "}{t}〜{menu ? addMin(t, menu.minutes) : ""}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <p role="status" className={`rounded-lg border p-3 text-sm ${date && start ? "border-silver" : "border-line text-muted"}`}>
            {date && start && menu ? <>選択中：<b>{fmtMD(date)} {start}〜{addMin(start, menu.minutes)}</b>　{menu.name}</> : "日付と時間を選ぶと、ここに表示されます"}
          </p>
        </>
      ) : (
        <label className="grid grid-cols-1 gap-1 text-sm">
          <span className={step}>{num(2)}希望日（時間の希望は特記事項へ）</span>
          <input name="consultDate" type="date" min={today} required className={input} />
          <span className="text-xs text-muted">担当者が日程を調整して、確定したらお知らせします。</span>
        </label>
      )}
    </div>
  );
}
