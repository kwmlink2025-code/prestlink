"use client";
import { useRef } from "react";
import { useFormStatus } from "react-dom";

export interface ConfirmSpec {
  title: string; // 何を確定するか
  points?: string[]; // 確定すると起きること
  irreversible?: boolean; // 取り消せない操作か
  note?: string; // 取り消し方など
  ok?: string; // 確認ダイアログの実行ボタン名
}
type Tone = "primary" | "ghost" | "danger";
const TONE: Record<Tone, string> = {
  primary: "bg-accent text-white",
  ghost: "border border-line bg-surface2 text-fg",
  danger: "border border-accent bg-transparent text-accent",
};

/**
 * フォームの送信ボタン。
 * - ボタン名は「何をするか」を動詞で示し、下に補足(hint)を表示する
 * - confirm を渡すと、送信前に「何が確定するか」を確認ダイアログで示す(入力チェックが通ってから開く)
 * - 送信中は無効化して二重送信を防ぐ
 */
export function ConfirmSubmit({ children, hint, confirm, tone = "primary", name, value, full, pendingText = "処理中…", className = "" }: {
  children: React.ReactNode; hint?: string; confirm?: ConfirmSpec; tone?: Tone; name?: string; value?: string; full?: boolean; pendingText?: string; className?: string;
}) {
  const { pending } = useFormStatus();
  const btnRef = useRef<HTMLButtonElement>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const cls = `inline-flex min-h-12 items-center justify-center gap-1 rounded-lg px-4 font-semibold disabled:opacity-50 ${TONE[tone]} ${full ? "w-full" : ""} ${className}`;
  const open = () => { const f = btnRef.current?.form; if (f && !f.reportValidity()) return; dlg.current?.showModal(); };
  return (
    <div className={full ? "w-full" : ""}>
      {confirm ? (
        <button ref={btnRef} type="button" onClick={open} disabled={pending} className={cls} aria-haspopup="dialog">{pending ? pendingText : children}</button>
      ) : (
        <button ref={btnRef} type="submit" name={name} value={value} disabled={pending} className={cls}>{pending ? pendingText : children}</button>
      )}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {confirm && (
        <dialog ref={dlg} className="m-auto w-[min(92vw,28rem)] rounded-xl border border-line bg-surface p-0 text-fg backdrop:bg-[var(--scrim)]">
          <div className="grid grid-cols-1 gap-3 p-5">
            <h2 className="text-lg font-bold">{confirm.title}</h2>
            {confirm.points && confirm.points.length > 0 && (
              <div>
                <p className="mb-1 text-xs text-muted">この操作で行われること</p>
                <ul className="grid grid-cols-1 gap-1 text-sm">{confirm.points.map((p) => <li key={p} className="flex gap-2"><span aria-hidden className="text-silver">✔</span><span>{p}</span></li>)}</ul>
              </div>
            )}
            {confirm.irreversible && <p className="rounded-md border border-accent p-2 text-sm text-accent"><span aria-hidden>⚠ </span>確定後は元に戻せません。</p>}
            {confirm.note && <p className="text-xs text-muted">{confirm.note}</p>}
            <div className="mt-1 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => dlg.current?.close()} className="min-h-12 rounded-lg border border-line bg-surface2 font-semibold">やめる</button>
              <button type="submit" name={name} value={value} disabled={pending} onClick={() => dlg.current?.close()} className={`min-h-12 rounded-lg font-semibold ${tone === "danger" ? "border border-accent text-accent" : "bg-accent text-white"}`}>{confirm.ok ?? "確定する"}</button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
