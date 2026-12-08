"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { customerPreviewChange, customerSubmitChange, adminPreviewChange, adminSubmitChange, type ChangePreview } from "@/app/change-actions";
import { ChangeDiff } from "./ChangeDiff";
import { btnPrimary, input } from "./ui";

export interface ChangeFormOrder {
  id: string; no: string; kind: "service" | "product"; vehicle: string; plate: string; vin: string; requesterName: string; placeNote: string; note: string; desiredDeadline: string;
  date: string; startTime: string; hasRequest: boolean; lines: { itemId: string; name: string; unit: string; qty: number; deliveredQty: number; unitPrice: number }[];
}

/** 変更申請フォーム。「変更内容を確認」→ 変更前/後の差分を見て →「この内容で申請する」。入力は確認中も残す。 */
export function ChangeForm({ order: o, area, requestKey, today, backHref }: { order: ChangeFormOrder; area: "admin" | "customer"; requestKey: string; today: string; backHref: string }) {
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [preview, setPreview] = useState<ChangePreview | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [preFn, subFn] = area === "admin" ? [adminPreviewChange, adminSubmitChange] : [customerPreviewChange, customerSubmitChange];
  const data = () => new FormData(form.current!);

  const toConfirm = () => {
    if (!form.current!.reportValidity()) return;
    setError("");
    start(async () => {
      const r = await preFn(undefined, data());
      if (r?.error) setError(r.error); else if (r?.preview) { setPreview(r.preview); window.scrollTo({ top: 0 }); }
    });
  };
  const submit = () => {
    setError("");
    start(async () => {
      const r = await subFn(undefined, data());
      if (r?.error) { setError(r.error); setPreview(null); } else router.push(`${backHref}${backHref.includes("?") ? "&" : "?"}changed=${preview?.needsApproval ? "pending" : "applied"}`);
    });
  };
  const svc = o.kind === "service";
  const field = (label: string, name: string, v: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="grid grid-cols-1 gap-1 text-sm">{label}<input name={name} defaultValue={v} className={input} {...extra} /></label>
  );
  return (
    <form ref={form} onSubmit={(e) => e.preventDefault()}>
      <input type="hidden" name="orderId" value={o.id} /><input type="hidden" name="requestKey" value={requestKey} />
      <div className={preview ? "hidden" : "grid grid-cols-1 gap-4 pb-28 md:pb-0"}>
        <p className="rounded-lg border border-line p-3 text-sm">変更したい項目だけ書き換えてください。<b>車種・日時・数量・場所・金額</b>の変更は、{area === "customer" ? "担当者" : "取引先"}の承認が必要です（承認されるまで、いまの内容のまま進みます）。</p>
        {svc && field("車種", "vehicle", o.vehicle, { required: true, maxLength: 40 })}
        {svc && field("登録番号", "plate", o.plate, { maxLength: 30 })}
        {svc && o.hasRequest && field("車台番号", "vin", o.vin, { maxLength: 30 })}
        {o.hasRequest && field("依頼担当者名", "requesterName", o.requesterName, { required: true, maxLength: 40 })}
        {svc && o.hasRequest && field("施工場所の補足", "placeNote", o.placeNote, { maxLength: 100 })}
        {field(svc ? "施工日" : "納品希望日", "date", o.date, { type: "date", min: today })}
        {svc && o.startTime && field("開始時刻", "startTime", o.startTime, { type: "time", step: 900 })}
        {o.hasRequest && svc && field("希望納期", "desiredDeadline", o.desiredDeadline, { type: "date", min: today })}
        {!svc && o.lines.map((l) => field(`${l.name} の数量（${l.unit}）`, `qty:${l.itemId}`, String(l.qty), { type: "number", inputMode: "numeric", min: Math.max(1, l.deliveredQty), max: 9999 }))}
        {area === "admin" && o.lines.map((l) => field(`${l.name} の単価（税抜・円）`, `price:${l.itemId}`, String(l.unitPrice), { type: "number", inputMode: "numeric", min: 0, max: 10000000 }))}
        <label className="grid grid-cols-1 gap-1 text-sm">特記事項<textarea name="note" rows={3} maxLength={500} defaultValue={o.note} className={input} /></label>
        <label className="grid grid-cols-1 gap-1 text-sm">変更の理由（必須）<input name="reason" required maxLength={200} className={input} placeholder="例：お客様のご都合で日程が変わりました" /></label>
        {error && <p role="alert" className="rounded-md border border-accent p-2 text-sm text-accent">⚠ {error}</p>}
        <div className="safe-b fixed inset-x-0 bottom-14 z-10 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0">
          <button type="button" onClick={toConfirm} disabled={pending} className={`${btnPrimary} w-full`}>{pending ? "確認中…" : "変更内容を確認する"}</button>
        </div>
      </div>
      {preview && (
        <div className="grid grid-cols-1 gap-4 pb-28 md:pb-0">
          <h2 className="text-xl font-bold">変更内容の確認</h2>
          <ChangeDiff changes={preview.changes} />
          <p role="note" className="rounded-lg border border-silver p-3 text-sm">
            {preview.needsApproval ? `この変更は「承認が必要」な項目を含むため、${preview.approver}の承認待ちになります。承認されるまで、受注の内容は変わりません。` : "この変更は承認が不要な項目だけなので、申請するとすぐに反映されます。変更の記録は履歴に残ります。"}
          </p>
          {error && <p role="alert" className="rounded-md border border-accent p-2 text-sm text-accent">⚠ {error}</p>}
          <div className="safe-b fixed inset-x-0 bottom-14 z-10 grid grid-cols-2 gap-2 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0">
            <button type="button" onClick={() => setPreview(null)} disabled={pending} className="min-h-12 rounded-lg border border-line bg-surface2 font-semibold">修正する</button>
            <button type="button" onClick={submit} disabled={pending} className={btnPrimary}>{pending ? "送信中…" : preview.needsApproval ? "この内容で申請する" : "この内容で変更する"}</button>
          </div>
        </div>
      )}
    </form>
  );
}
