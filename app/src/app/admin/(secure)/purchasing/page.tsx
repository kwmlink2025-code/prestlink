import { connection } from "next/server";
import { randomUUID } from "node:crypto";
import { repo } from "@/lib/repo";
import { Card, Section, PageHeader, Pill, Row, Empty, Notice, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { createPOAction, approvePOAction, cancelPOAction, receivePOAction } from "@/app/actions";
import { ORDER_LIMIT_YEN } from "@/lib/purchase";
import { yen } from "@/lib/money";

const LABEL = { draft: "下書き", ordered: "発注済（入荷待ち）", partial: "一部入荷", received: "入荷完了", cancelled: "取消" } as const;

export default async function Purchasing() {
  await connection();
  const [cands, pos, sups] = await Promise.all([repo.orderCandidates(), repo.purchaseOrders(), repo.suppliers()]);
  const waiting = pos.filter((p) => p.status === "ordered" || p.status === "partial");
  return (
    <>
      <PageHeader title="仕入・発注" desc="①発注候補から発注書（下書き）を作る → ②内容を確認して承認 → ③届いたら入荷を記録、の順に進めます。" />
      <Notice>自動発注はオフです。承認しても仕入先へは送信されません（記録のみ）。実際の発注は電話・メール等で行ってください。1回の上限は {yen(ORDER_LIMIT_YEN)} です。</Notice>
      <Section title={`① 発注候補（${cands.length}）`} desc="販売可能な在庫＋発注済みの数が、最低在庫を下回っている商品です">
        {cands.length === 0 && <Empty>✔ 発注が必要な商品はありません</Empty>}
        {cands.map((c) => (
          <Card key={c.itemId} className="border-silver">
            <div className="font-semibold">{c.name}</div>
            <div className="text-xs text-muted">販売可能 {c.available} ＋ 発注済み {c.onOrder} ／ 最低在庫 {c.min} ／ 適正在庫 {c.target}</div>
            <ActionForm action={createPOAction} className="mt-2 grid grid-cols-1 gap-2">
              <input type="hidden" name="requestKey" value={randomUUID()} /><input type="hidden" name="supplierId" value={c.supplierId ?? sups[0]?.id} />
              <label className="grid grid-cols-1 gap-1 text-xs">発注する数量（{c.unit}・適正在庫までの推奨数を入力済み）<input name={`qty_${c.itemId}`} type="number" inputMode="numeric" min={1} defaultValue={c.suggest} className={input} /></label>
              <ConfirmSubmit full tone="ghost" hint="下書きを作るだけで、まだ発注は確定しません">発注書の下書きを作る</ConfirmSubmit>
            </ActionForm>
          </Card>
        ))}
      </Section>
      <Section title="② ③ 発注書の一覧" desc={waiting.length > 0 ? `入荷待ちが ${waiting.length} 件あります` : undefined}>
        {pos.length === 0 && <Empty>発注書はまだありません</Empty>}
        {pos.map((p) => (
          <Card key={p.id} className={`grid grid-cols-1 gap-2 text-sm ${p.status === "draft" ? "border-accent" : p.status === "ordered" || p.status === "partial" ? "border-silver" : ""}`}>
            <div className="flex items-center justify-between"><b>{p.no}</b><Pill alert={p.status === "draft"}>{LABEL[p.status]}</Pill></div>
            <div className="text-muted">{p.supplierName}</div>
            {p.lines.map((l) => <Row key={l.itemId} k={l.name} v={`入荷 ${l.received} ／ 発注 ${l.qty}`} />)}
            <Row k="合計（税抜）" v={yen(p.total)} strong />
            {p.cancelReason && <div className="text-xs text-muted">取消理由: {p.cancelReason}</div>}
            {p.status === "draft" && (
              <ActionForm action={approvePOAction}><input type="hidden" name="id" value={p.id} />
                <ConfirmSubmit full confirm={{ title: "この発注書を承認しますか？", points: [`${p.supplierName} への発注（${yen(p.total)}）を確定として記録します`, "発注済みの数として在庫計画に反映されます"], note: "仕入先への送信は行いません。実際の発注は別途行ってください。", ok: "承認して発注済にする" }}>✔ 承認して「発注済」にする</ConfirmSubmit>
              </ActionForm>
            )}
            {(p.status === "ordered" || p.status === "partial") && (
              <ActionForm action={receivePOAction} className="grid grid-cols-1 gap-2 rounded-lg border border-line p-2"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="receiptKey" value={randomUUID()} />
                <div className="text-xs font-semibold">届いた数量を入力（分けて届いた場合は届いた分だけ）</div>
                {p.lines.filter((l) => l.qty > l.received).map((l) => <label key={l.itemId} className="flex items-center justify-between gap-2 text-xs">{l.name}（残り {l.qty - l.received}）<input name={`qty_${l.itemId}`} type="number" inputMode="numeric" min={0} max={l.qty - l.received} defaultValue={l.qty - l.received} className={`${input} !w-24 text-center`} /></label>)}
                <ConfirmSubmit full confirm={{ title: "入荷を記録しますか？", points: ["入力した数量を在庫に追加します（仕入入庫）", "すべて届くと発注書が「入荷完了」になります"], ok: "入荷を記録する" }}>✔ 入荷を記録して在庫に反映</ConfirmSubmit>
              </ActionForm>
            )}
            {(p.status === "draft" || p.status === "ordered") && (
              <details className="rounded-lg border border-line p-2">
                <summary className="min-h-10 cursor-pointer py-2 text-muted">この発注書を取り消す</summary>
                <ActionForm action={cancelPOAction} className="grid grid-cols-1 gap-2 pt-2"><input type="hidden" name="id" value={p.id} />
                  <label className="grid grid-cols-1 gap-1 text-xs">取消の理由（必須）<input name="reason" required className={input} /></label>
                  <ConfirmSubmit tone="danger" confirm={{ title: "この発注書を取り消しますか？", points: ["発注書を「取消」にします（履歴は残ります）"], irreversible: true, ok: "取り消す" }}>取り消す</ConfirmSubmit>
                </ActionForm>
              </details>
            )}
          </Card>
        ))}
      </Section>
    </>
  );
}
