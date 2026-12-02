"use client";
import { useActionState, useState } from "react";
import type { ImportState } from "@/app/actions";
import { btnGhost, btnPrimary, input } from "./ui";

const ACT = { create: "新規", update: "更新", unchanged: "変更なし", error: "エラー" } as const;
/** CSV取り込み: ファイル/貼り付け → プレビュー(エラー・重複・変更点を明示) → 反映 */
export function ImportForm({ preview, apply }: { preview: (p: ImportState, f: FormData) => Promise<ImportState>; apply: (p: ImportState, f: FormData) => Promise<ImportState> }) {
  const [csv, setCsv] = useState("");
  const [pv, runPv, pvPending] = useActionState(preview, undefined);
  const [ap, runAp, apPending] = useActionState(apply, undefined);
  const st = ap ?? pv;
  const rows = st?.rows ?? [];
  const hasError = rows.some((r) => r.action === "error");
  const actionable = rows.some((r) => r.action === "create" || r.action === "update");
  return (
    <form className="grid grid-cols-1 gap-3">
      <input type="file" accept=".csv,text/csv" aria-label="CSVファイル" className="min-h-12 text-sm"
        onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); }} />
      <textarea name="csv" value={csv} onChange={(e) => setCsv(e.target.value)} rows={5} placeholder="① CSVファイルを選ぶか、ここに貼り付け（UTF-8）" className={`${input} font-mono !text-xs`} />
      <div className="grid grid-cols-2 gap-2">
        <div><button formAction={runPv} disabled={pvPending || !csv} className={`${btnGhost} w-full`}>{pvPending ? "確認中…" : "② プレビューで確認"}</button><p className="mt-1 text-xs text-muted">まだ反映されません</p></div>
        <div><button formAction={runAp} disabled={apPending || !csv || hasError || !actionable} className={`${btnPrimary} w-full`}>{apPending ? "反映中…" : "③ この内容で反映"}</button>
          <p className="mt-1 text-xs text-muted">{!pv ? "先にプレビューしてください" : hasError ? "⚠ エラーを直すと反映できます" : !actionable ? "変更はありません" : `新規${rows.filter((r) => r.action === "create").length}件・更新${rows.filter((r) => r.action === "update").length}件を反映します`}</p></div>
      </div>
      {st?.headerError && <p role="alert" className="rounded-md border border-accent p-2 text-sm text-accent">⚠ {st.headerError}</p>}
      {st?.error && <p role="alert" className="rounded-md border border-accent p-2 text-sm text-accent">⚠ {st.error}</p>}
      {st?.done && <p role="status" className="rounded-md border border-silver p-2 text-sm">✔ {st.done}</p>}
      {rows.length > 0 && (
        <ul className="grid grid-cols-1 gap-1 text-sm">
          {rows.map((r) => (
            <li key={r.line} className={`rounded-md border p-2 ${r.action === "error" ? "border-accent" : "border-line"}`}>
              <div className="flex justify-between"><b>{r.line}行目 {r.item?.code}</b><span>{r.action === "error" ? "✕ " : r.action === "unchanged" ? "－ " : "✔ "}{ACT[r.action]}</span></div>
              {r.errors.map((e) => <div key={e} className="text-accent">{e}</div>)}
              {r.changes.map((c) => <div key={c} className="text-xs text-muted">{c}</div>)}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
