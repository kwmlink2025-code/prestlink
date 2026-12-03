"use client";
import { useRef } from "react";
import { usePrefs } from "./PrefsProvider";
import { THEMES, type Prefs } from "@/lib/prefs";

function Seg<K extends keyof Prefs>({ label, k, options }: { label: string; k: K; options: [Prefs[K], string][] }) {
  const { prefs, set } = usePrefs();
  return (
    <fieldset className="grid grid-cols-1 gap-1">
      <legend className="mb-1 text-sm font-semibold">{label}</legend>
      <div className="grid grid-cols-1 gap-1" style={{ gridTemplateColumns: `repeat(${options.length},1fr)` }}>
        {options.map(([v, t]) => {
          const on = prefs[k] === v;
          return (
            <button key={String(v)} type="button" aria-pressed={on} onClick={() => set({ [k]: v } as Partial<Prefs>)}
              className={`min-h-11 rounded-lg border px-2 text-sm ${on ? "border-silver bg-surface2 font-semibold text-fg" : "border-line text-muted"}`}>
              {on && <span aria-hidden>✔ </span>}{t}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** ヘッダーの「表示設定」。文字サイズ・詰め具合・コントラスト・カレンダーの既定を利用者ごとに変更できる。 */
export function SettingsButton() {
  const ref = useRef<HTMLDialogElement>(null);
  const { prefs, set, reset } = usePrefs();
  const hours = Array.from({ length: 25 }, (_, i) => i);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className="flex min-h-10 items-center gap-1 rounded-md border border-line px-2 text-xs text-fg" aria-haspopup="dialog">
        <span aria-hidden>⚙</span><span>表示設定</span>
      </button>
      <dialog ref={ref} aria-labelledby="prefs-title" className="m-auto max-h-[90dvh] w-[min(94vw,30rem)] overflow-y-auto rounded-xl border border-line bg-surface p-0 text-fg backdrop:bg-[var(--scrim)]">
        <div className="sticky top-0 flex items-center justify-between border-b border-line bg-surface px-4 py-3">
          <h2 id="prefs-title" className="text-lg font-bold">表示設定</h2>
          <button type="button" onClick={() => ref.current?.close()} className="min-h-10 rounded-md border border-line px-3 text-sm">閉じる</button>
        </div>
        <div className="grid grid-cols-1 gap-5 p-4">
          <p className="text-xs text-muted">変更はすぐに反映され、この端末に保存されます。業務データには影響しません。</p>
          <fieldset className="grid grid-cols-1 gap-1">
            <legend className="mb-1 text-sm font-semibold">背景の色</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {THEMES.map((t) => {
                const on = prefs.theme === t.id;
                return (
                  <button key={t.id} type="button" aria-pressed={on} onClick={() => set({ theme: t.id })}
                    className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg border-2 text-sm ${on ? "border-accent font-semibold" : "border-line"}`}>
                    <span aria-hidden className="flex h-5 w-12 overflow-hidden rounded border border-line"><span className="flex-1" style={{ background: t.bg }} /><span className="flex-1" style={{ background: t.surface }} /></span>
                    <span>{on && "✔ "}{t.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <Seg label="文字の大きさ" k="textSize" options={[["md", "標準"], ["lg", "大"], ["xl", "特大"]]} />
          <Seg label="表示の詰め具合" k="density" options={[["comfortable", "ゆったり"], ["compact", "詰める"]]} />
          <Seg label="コントラスト" k="contrast" options={[["normal", "標準"], ["high", "はっきり"]]} />
          <hr className="border-line" />
          <Seg label="カレンダーを開いたときの表示" k="calView" options={[["month", "月"], ["week", "週"], ["day", "日"], ["list", "一覧"]]} />
          <Seg label="週の始まり" k="weekStart" options={[[1, "月曜日"], [0, "日曜日"]]} />
          <fieldset className="grid grid-cols-1 gap-1">
            <legend className="mb-1 text-sm font-semibold">週・日表示の時間帯</legend>
            <div className="flex items-center gap-2 text-sm">
              <select aria-label="開始時刻" value={prefs.dayStart} onChange={(e) => set({ dayStart: Math.min(Number(e.target.value), prefs.dayEnd - 1) })} className="min-h-11 flex-1 rounded-lg border border-line bg-surface2 px-2">
                {hours.slice(0, 24).map((h) => <option key={h} value={h}>{h}:00</option>)}
              </select>
              <span>〜</span>
              <select aria-label="終了時刻" value={prefs.dayEnd} onChange={(e) => set({ dayEnd: Math.max(Number(e.target.value), prefs.dayStart + 1) })} className="min-h-11 flex-1 rounded-lg border border-line bg-surface2 px-2">
                {hours.slice(1).map((h) => <option key={h} value={h}>{h}:00</option>)}
              </select>
            </div>
          </fieldset>
          <Seg label="キャンセルした予定" k="showCancelled" options={[[false, "表示しない"], [true, "表示する"]]} />
          <button type="button" onClick={reset} className="min-h-11 rounded-lg border border-line text-sm text-muted">すべて初期値に戻す</button>
        </div>
      </dialog>
    </>
  );
}
