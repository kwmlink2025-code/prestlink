import { connection } from "next/server";
import { notFound } from "next/navigation";
import { repo } from "@/lib/repo";
import { Card, Section, StatusBadge, btnPrimary, btnGhost } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { ActionForm } from "@/components/ActionForm";
import { yen } from "@/lib/money";
import { totals } from "@/lib/order";
import { advance, deliverOrder } from "@/app/actions";
import { DocPanel } from "@/components/DocPanel";

export default async function Detail(props: PageProps<"/admin/orders/[id]">) {
  await connection();
  const { id } = await props.params;
  const o = await repo.order(id);
  if (!o) notFound();
  const [items, partners, stock, report, docs, customers] = await Promise.all([repo.items(), repo.partners(), repo.stock(), repo.report(id), repo.docs({ orderId: id }), repo.customers()]);
  const p = partners.find((x) => x.id === o.partnerId);
  const t = totals(o);
  return (
    <>
      <Card className="mb-4">
        <div className="mb-1 flex items-center justify-between"><span className="text-sm text-muted">{o.no}</span><StatusBadge s={o.status} /></div>
        <div className="text-lg font-bold">{o.kind === "service" ? "施工" : "商品注文"}</div>
        {o.vehicle && <div className="text-sm text-muted">{o.vehicle}（{o.plate}）</div>}
        <div className="text-sm text-muted">日程 {o.date} {o.startTime ?? ""}{o.endTime ? `–${o.endTime}` : ""} ・ 経路 {o.channel}{o.deliveryMethod && ` ・ ${o.deliveryMethod === "own" ? "自社配達" : "宅配便"}`}</div>
        {o.note && <div className="mt-2 rounded-md bg-surface2 p-2 text-sm">{o.note}</div>}
      </Card>
      <Section title="明細（確定時スナップショット）">
        {o.lines.map((l) => {
          const item = items.find((i) => i.id === l.itemId)!;
          const st = stock.find((s) => s.item.id === l.itemId);
          const short = o.kind === "product" && o.status !== "delivered" && st && st.available < 0;
          return (
            <Card key={l.itemId} className="text-sm">
              <div className="font-semibold">{item.name}</div>
              <div className="flex justify-between"><span className="text-muted">数量（納品済）</span><span>{l.qty}{item.unit}（{l.deliveredQty}）</span></div>
              <div className="flex justify-between"><span className="text-muted">定価 → 販売単価</span><span>{yen(l.listPrice)} → <b>{yen(l.unitPrice)}</b></span></div>
              <div className="flex justify-between"><span className="text-muted">適用ルール / 税率</span><span>{l.appliedRule === "standard" ? "標準販売価格" : `ルール ${l.appliedRule}`} / {l.taxRate}%</span></div>
              {short && <div className="mt-1 text-accent">⚠ 在庫不足（販売可能 {st!.available}）— 入庫または取り寄せが必要</div>}
            </Card>
          );
        })}
        <Card className="text-sm">
          <div className="flex justify-between"><span className="text-muted">小計（税抜）</span><span>{yen(t.net)}</span></div>
          <div className="flex justify-between"><span className="text-muted">消費税</span><span>{yen(t.tax)}</span></div>
          <div className="flex justify-between font-bold"><span>合計</span><span>{yen(t.gross)}</span></div>
          {o.feeSnapshot != null && <div className="mt-1 flex justify-between"><span className="text-muted">委託費（税抜）</span><span>{yen(o.feeSnapshot)}</span></div>}
        </Card>
      </Section>
      {o.kind === "service" && (
        <Section title="担当者">
          <Card className="text-sm">
            {p ? <>{p.name} ・ {o.assignment === "pending" ? "回答待ち" : "承認済み"}<div className="text-muted">{p.invoiceRegistered ? `適格請求書発行事業者 ${p.invoiceNo}` : "免税/非登録事業者"}</div></> : <>未選定</>}
          </Card>
        </Section>
      )}
      {report && (
        <Section title="作業報告">
          <Card className="grid gap-2 text-sm">
            <div className="text-muted">開始 {report.startedAt?.slice(11, 16)} ／ 完了 {report.completedAt?.slice(11, 16) ?? "—"}</div>
            {([["施工前", report.before], ["施工後", report.after]] as const).map(([label, ph]) => ph.length > 0 && (
              <div key={label}><div className="mb-1 text-xs text-muted">{label}</div><div className="grid grid-cols-4 gap-1">{/* eslint-disable-next-line @next/next/no-img-element */}{ph.map((p, i) => <img key={i} src={p.dataUrl} alt={`${label}${i + 1}`} className="aspect-square rounded object-cover" />)}</div></div>
            ))}
            {report.materials.length > 0 && <div>使用材料: {report.materials.map((m) => `${items.find((i) => i.id === m.itemId)?.name} ${m.qty}（標準${m.std}）`).join("、")}</div>}
            {report.additionalWork && <div className="rounded border border-accent p-2">追加作業の申告: {report.additionalWork}（金額反映は管理者確認）</div>}
            {report.issues && <div>問題点: {report.issues}</div>}
            {report.signature && <div className="flex items-center gap-2"><span>受領者: {report.signature.receiverName}</span>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={report.signature.dataUrl} alt="サイン" className="h-12 rounded bg-white" /></div>}
          </Card>
        </Section>
      )}
      <DocPanel docs={docs} defaultTo={customers.find((c) => c.id === o.customerId)?.email} />
      <div className="grid gap-2 md:grid-cols-2">
        {o.kind === "product" && o.status !== "delivered" && o.status !== "cancelled" && (
          <ActionForm action={deliverOrder} className="md:col-span-2">
            <input type="hidden" name="id" value={o.id} />
            <SubmitButton className={`${btnPrimary} w-full`}>納品完了にする（在庫を減らす）</SubmitButton>
          </ActionForm>
        )}
        <form action={advance} className="contents">
          <input type="hidden" name="id" value={o.id} />
          {o.status === "new" && <button name="status" value={o.kind === "product" ? "confirmed" : "scheduling"} className={btnGhost}>{o.kind === "product" ? "受注を承認（引当）" : "内容確認OK → 日程調整へ"}</button>}
          {o.kind === "service" && o.status === "awaiting_receipt" && <button name="status" value="delivered" className={btnPrimary}>納品完了にする</button>}
          {o.status !== "cancelled" && o.status !== "delivered" && <button name="status" value="cancelled" className={btnGhost}>キャンセル</button>}
        </form>
      </div>
    </>
  );
}
