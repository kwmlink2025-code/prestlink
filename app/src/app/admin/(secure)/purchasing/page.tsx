import { connection } from "next/server";
import { randomUUID } from "node:crypto";
import { repo } from "@/lib/repo";
import { Card, Section, btnPrimary, btnGhost, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { createPOAction, approvePOAction, cancelPOAction, receivePOAction } from "@/app/actions";
import { ORDER_LIMIT_YEN } from "@/lib/purchase";
import { yen } from "@/lib/money";

const LABEL = { draft: "下書き", ordered: "発注済", partial: "一部入荷", received: "入荷完了", cancelled: "取消" } as const;

export default async function Purchasing() {
  await connection();
  const [cands, pos, sups] = await Promise.all([repo.orderCandidates(), repo.purchaseOrders(), repo.suppliers()]);
  return (
    <>
      <Card className="mb-4 text-xs text-muted">自動発注は<b>無効</b>です。発注候補から発注書（下書き）を作り、内容を確認して承認します。承認しても仕入先への送信は行いません（記録のみ）。1回の上限 {yen(ORDER_LIMIT_YEN)}。</Card>
      <Section title={`発注候補（${cands.length}）— 販売可能在庫＋発注残が最低在庫を下回る商品`}>
        {cands.length === 0 && <Card className="text-muted">発注が必要な商品はありません</Card>}
        {cands.map((c) => (
          <Card key={c.itemId}>
            <div className="font-semibold">{c.name}</div>
            <div className="text-xs text-muted">販売可能 {c.available} ＋ 発注残 {c.onOrder} ／ 最低 {c.min} ／ 適正 {c.target}</div>
            <ActionForm action={createPOAction} className="mt-2 flex items-end gap-2">
              <input type="hidden" name="requestKey" value={randomUUID()} /><input type="hidden" name="supplierId" value={c.supplierId ?? sups[0]?.id} />
              <label className="grid flex-1 gap-1 text-xs">発注数量（{c.unit}）<input name={`qty_${c.itemId}`} type="number" inputMode="numeric" min={1} defaultValue={c.suggest} className={input} /></label>
              <SubmitButton className={btnGhost}>下書き作成</SubmitButton>
            </ActionForm>
          </Card>
        ))}
      </Section>
      <Section title="発注書">
        {pos.map((p) => (
          <Card key={p.id} className="grid gap-2 text-sm">
            <div className="flex items-center justify-between"><b>{p.no}</b><span className="rounded-full border border-line px-2 text-xs">{LABEL[p.status]}</span></div>
            <div className="text-muted">{p.supplierName} ・ {yen(p.total)}（税抜）</div>
            {p.lines.map((l) => <div key={l.itemId} className="flex justify-between"><span>{l.name}</span><span>{l.received}/{l.qty}</span></div>)}
            {p.cancelReason && <div className="text-xs text-muted">取消理由: {p.cancelReason}</div>}
            {p.status === "draft" && <ActionForm action={approvePOAction}><input type="hidden" name="id" value={p.id} /><SubmitButton className={`${btnPrimary} w-full`}>承認して発注済にする</SubmitButton></ActionForm>}
            {(p.status === "ordered" || p.status === "partial") && (
              <ActionForm action={receivePOAction} className="grid gap-2"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="receiptKey" value={randomUUID()} />
                {p.lines.filter((l) => l.qty > l.received).map((l) => <label key={l.itemId} className="flex items-center justify-between gap-2 text-xs">入荷数（残 {l.qty - l.received}）<input name={`qty_${l.itemId}`} type="number" inputMode="numeric" min={0} max={l.qty - l.received} defaultValue={l.qty - l.received} className={`${input} !w-24 text-center`} /></label>)}
                <SubmitButton className={btnPrimary}>入荷を記録（在庫に反映）</SubmitButton></ActionForm>
            )}
            {(p.status === "draft" || p.status === "ordered") && (
              <ActionForm action={cancelPOAction} className="flex gap-2"><input type="hidden" name="id" value={p.id} /><input name="reason" required placeholder="取消理由（必須）" className={input} /><SubmitButton className={btnGhost}>取消</SubmitButton></ActionForm>
            )}
          </Card>
        ))}
      </Section>
    </>
  );
}
