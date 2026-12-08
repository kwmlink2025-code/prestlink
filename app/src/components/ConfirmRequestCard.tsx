import { Card, input } from "./ui";
import { ActionForm } from "./ActionForm";
import { ConfirmSubmit } from "./ConfirmSubmit";
import { confirmProxyRequest } from "@/app/request-actions";
import { CHANNEL_LABEL } from "@/lib/request";
import type { Item, Order } from "@/lib/domain";

/** 取引先向け: 担当者が代わりに入力した依頼の内容確認。確認するまで「未確認」と表示する。 */
export function ConfirmRequestCard({ order: o, items }: { order: Order; items: Item[] }) {
  const name = (id: string) => items.find((i) => i.id === id)?.name ?? "";
  return (
    <Card className="grid grid-cols-1 gap-2 border-accent" id={`confirm-${o.id}`}>
      <div className="text-sm font-semibold text-accent">⏳ 内容のご確認をお願いします（{CHANNEL_LABEL[o.channel]}で承った依頼）</div>
      <p className="text-xs text-muted">担当者が、{CHANNEL_LABEL[o.channel]}で承った内容を入力しました。内容が合っているかご確認ください。</p>
      <dl className="grid grid-cols-1 gap-1 text-sm">
        <div className="flex justify-between gap-2"><dt className="text-muted">依頼番号</dt><dd>{o.no}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-muted">施工内容</dt><dd className="text-right">{o.lines.map((l) => name(l.itemId)).join("、")}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-muted">車両</dt><dd>{o.vehicle}（{o.plate || "番号未入力"}）</dd></div>
        {o.request?.vin && <div className="flex justify-between gap-2"><dt className="text-muted">車台番号</dt><dd>{o.request.vin}</dd></div>}
        <div className="flex justify-between gap-2"><dt className="text-muted">店舗</dt><dd>{o.branchName}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-muted">希望日</dt><dd>{o.date ?? "未定"}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-muted">依頼担当者</dt><dd>{o.request?.requesterName}</dd></div>
        {o.note && <div className="flex justify-between gap-2"><dt className="text-muted">特記事項</dt><dd className="text-right">{o.note}</dd></div>}
      </dl>
      <ActionForm action={confirmProxyRequest} className="grid grid-cols-1 gap-2">
        <input type="hidden" name="id" value={o.id} />
        <ConfirmSubmit name="res" value="confirmed" full pendingText="送信中…" confirm={{ title: "この内容で間違いありませんか？", points: ["確認した日時と、確認した方が記録されます", "この内容は、施工の手配と、納品書・請求書の作成に使われます"], ok: "間違いありません" }}>この内容で間違いありません</ConfirmSubmit>
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm text-silver underline">内容が違う場合はこちら</summary>
          <label className="mt-2 grid grid-cols-1 gap-1 text-sm">違っている内容<textarea name="note" rows={3} maxLength={500} className={input} placeholder="例：車種はアルファードではなくヴェルファイアです" /></label>
          <div className="mt-2"><ConfirmSubmit name="res" value="disputed" tone="ghost" full pendingText="送信中…" confirm={{ title: "相違の内容を送信しますか？", points: ["担当者に通知され、内容を確認のうえ連絡します"], ok: "送信する" }}>違いを連絡する</ConfirmSubmit></div>
        </details>
      </ActionForm>
    </Card>
  );
}
