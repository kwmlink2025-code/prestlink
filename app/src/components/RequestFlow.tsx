"use client";
import { useRef, useState, useTransition } from "react";
import { previewServiceRequest, submitServiceRequest, type Preview } from "@/app/request-actions";
import { btnPrimary } from "./ui";

/**
 * 施工依頼フォームの枠。「確認画面へ」→ 一覧で内容を確認 → 「この内容で依頼を確定する」。
 * 入力欄は確認中も消さずに残す(「修正する」で戻れる)。サーバーの検証エラーでも入力は失われない。
 */
export function RequestFlow({ children }: { children: React.ReactNode }) {
  const form = useRef<HTMLFormElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const data = () => new FormData(form.current!);

  const toConfirm = () => {
    if (!form.current!.reportValidity()) return;
    setError("");
    start(async () => {
      const r = await previewServiceRequest(undefined, data());
      if (r?.error) setError(r.error); else if (r?.preview) { setPreview(r.preview); window.scrollTo({ top: 0 }); }
    });
  };
  const submit = () => {
    setError("");
    start(async () => {
      const r = await submitServiceRequest(undefined, data()); // 成功時はサーバーが履歴画面へ移動する
      if (r?.error) { setError(r.error); setPreview(null); window.scrollTo({ top: 0 }); }
    });
  };

  return (
    <form ref={form} onSubmit={(e) => e.preventDefault()}>
      <div className={preview ? "hidden" : "grid grid-cols-1 gap-4 pb-28 md:pb-0"}>
        {children}
        {error && <p role="alert" className="rounded-md border border-accent p-2 text-sm text-accent">⚠ {error}</p>}
        <div className="safe-b fixed inset-x-0 bottom-14 z-10 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0">
          <button type="button" onClick={toConfirm} disabled={pending} className={`${btnPrimary} w-full`}>{pending ? "確認中…" : "確認画面へ進む"}</button>
        </div>
      </div>
      {preview && (
        <div className="grid grid-cols-1 gap-4 pb-28 md:pb-0">
          <h2 className="text-xl font-bold">依頼内容の確認</h2>
          <p role="note" className="rounded-lg border border-silver p-3 text-sm">{preview.notice}</p>
          <dl className="grid grid-cols-1 divide-y divide-line rounded-xl border border-line bg-surface">
            {preview.rows.map(([k, v]) => <div key={k} className="grid grid-cols-3 gap-2 p-3 text-sm"><dt className="text-muted">{k}</dt><dd className="col-span-2 break-words font-medium">{v}</dd></div>)}
          </dl>
          <section className="rounded-xl border border-line bg-surface p-3 text-sm" aria-label="適用価格">
            <div className="mb-1 font-semibold">施工内容と御社価格（税抜）</div>
            {preview.lines.map((l, n) => <div key={n} className="flex justify-between gap-2 py-0.5"><span>{l.name}</span><span>{l.price}</span></div>)}
            <div className="mt-2 flex justify-between border-t border-line pt-2 font-bold"><span>合計（税抜）</span><span>{preview.net}</span></div>
            <div className="flex justify-between text-muted"><span>税込の目安</span><span>{preview.gross}</span></div>
            <p className="mt-2 text-xs text-muted">金額は、契約価格にもとづく概算です。追加の作業が発生した場合は、事前にご確認します。</p>
          </section>
          {preview.attachments.length > 0 && <div className="grid grid-cols-3 gap-2">{preview.attachments.map((a, n) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={n} src={a.dataUrl} alt={a.name} className="aspect-square w-full rounded-lg border border-line object-cover" />)}</div>}
          {error && <p role="alert" className="rounded-md border border-accent p-2 text-sm text-accent">⚠ {error}</p>}
          <div className="safe-b fixed inset-x-0 bottom-14 z-10 grid grid-cols-2 gap-2 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0">
            <button type="button" onClick={() => setPreview(null)} disabled={pending} className="min-h-12 rounded-lg border border-line bg-surface2 font-semibold">修正する</button>
            <button type="button" onClick={submit} disabled={pending} className={btnPrimary}>{pending ? "送信中…" : "この内容で依頼を確定する"}</button>
          </div>
        </div>
      )}
    </form>
  );
}
