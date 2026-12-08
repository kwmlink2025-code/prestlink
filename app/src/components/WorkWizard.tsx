"use client";
import { useActionState, useState } from "react";
import type { FormState } from "@/app/actions";
import { PhotoPicker } from "./PhotoPicker";
import { btnGhost, btnPrimary, input } from "./ui";

export interface Mat { itemId: string; name: string; unit: string; std: number }
const STEPS = ["施工前写真", "使用材料・作業", "施工後写真", "確認"];

/** 4ステップの完了報告。全ステップを常時マウントし、非表示にするだけなのでFormDataに全値が載る。 */
export function WorkWizard({ id, mats, action }: { id: string; mats: Mat[]; action: (p: FormState, f: FormData) => Promise<FormState> }) {
  const [step, setStep] = useState(0);
  const [state, run, pending] = useActionState(action, undefined);
  const show = (i: number) => (i === step ? "grid grid-cols-1 gap-3" : "hidden");
  return (
    <form action={run} className="pb-32">
      <input type="hidden" name="id" value={id} />
      <ol className="mb-4 flex gap-1 text-xs" aria-label="進捗">{STEPS.map((s, i) => <li key={s} aria-current={i === step ? "step" : undefined} className={`flex-1 rounded-md border px-1 py-1 text-center ${i === step ? "border-accent text-fg" : "border-line text-muted"}`}>{i + 1}. {s}</li>)}</ol>
      <div className={show(0)}><PhotoPicker name="before" label="施工前の写真" /></div>
      <div className={show(1)}>
        <div className="text-sm font-semibold">使用材料（標準量を入力済み）</div>
        {mats.map((m) => (
          <label key={m.itemId} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3 text-sm">
            <span className="min-w-0">{m.name}<span className="block text-xs text-muted">標準 {m.std}{m.unit}</span></span>
            <input name={`mat_${m.itemId}`} type="number" inputMode="numeric" min={0} defaultValue={m.std} className={`${input} !w-20 text-center`} aria-label={`${m.name}の使用数量`} />
          </label>
        ))}
        <label className="grid grid-cols-1 gap-1 text-sm">追加作業（あれば。金額変更は管理者の確認が必要です）<textarea name="additionalWork" rows={2} className={input} /></label>
        <label className="grid grid-cols-1 gap-1 text-sm">問題点<textarea name="issues" rows={2} className={input} /></label>
        <label className="grid grid-cols-1 gap-1 text-sm">備考<textarea name="note" rows={2} className={input} /></label>
      </div>
      <div className={show(2)}><PhotoPicker name="after" label="施工後の写真" /></div>
      <div className={show(3)}><p className="rounded-lg border border-line bg-surface p-3 text-sm">内容を確認して「完了報告を送信」を押すと、材料の在庫が減り、受領者のサイン画面に進みます。</p></div>
      {state?.error && <p role="alert" className="mt-3 rounded-md border border-accent p-2 text-sm text-accent">⚠ {state.error}</p>}
      <div className="safe-b fixed inset-x-0 bottom-14 z-10 grid grid-cols-2 gap-2 border-t border-line bg-bg p-3 md:static md:mt-4 md:border-0 md:p-0">
        <button type="button" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0 || pending} className={btnGhost}>‹ 戻る</button>
        {step < 3 ? <button key="next" type="button" onClick={() => setStep(step + 1)} className={btnPrimary}>次へ：{STEPS[step + 1]} ›</button>
          : <button key="submit" type="submit" disabled={pending} className={btnPrimary}>{pending ? "送信中…" : "✔ 完了報告を送信 → 受領サインへ"}</button>}
      </div>
    </form>
  );
}
