import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { repo } from "@/lib/repo";
import { Card, PageHeader, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { SignaturePad } from "@/components/SignaturePad";
import { signDelivery } from "@/app/actions";
import { yen } from "@/lib/money";
import { totals } from "@/lib/order";

export default async function Sign(props: PageProps<"/partner/work/[id]/sign">) {
  await connection();
  const { id } = await props.params;
  const o = await repo.order(id);
  if (!o || o.partnerId !== (await requireSession()).partnerId) notFound();
  if (o.status === "delivered") redirect(`/partner/requests/${id}`);
  if (o.status !== "awaiting_receipt") redirect(`/partner/requests/${id}`);
  const [items, customers] = await Promise.all([repo.items(), repo.customers()]);
  const c = customers.find((x) => x.id === o.customerId)!;
  const t = totals(o);
  return (
    <ActionForm action={signDelivery} className="grid grid-cols-1 gap-4 pb-32">
      <input type="hidden" name="id" value={id} />
      <PageHeader title="受領サイン" desc="お客様に内容を確認していただき、サインをもらいます。" back={{ href: `/partner/requests/${id}`, label: "作業依頼に戻る" }} />
      <Card>
        <div className="mb-1 text-sm text-muted">ご確認ください（受領者の方に画面をお見せください）</div>
        <div className="font-semibold">{c.name} {o.branchName}</div>
        <div className="text-sm text-muted">{o.vehicle}（{o.plate}）</div>
        <ul className="mt-2 grid grid-cols-1 gap-1 text-sm">{o.lines.map((l) => <li key={l.itemId} className="flex justify-between"><span>{items.find((i) => i.id === l.itemId)?.name} ×{l.qty}</span>{c.showAmountsOnNote && <span>{yen(l.unitPrice * l.qty)}</span>}</li>)}</ul>
        {c.showAmountsOnNote && <div className="mt-2 flex justify-between border-t border-line pt-2 font-bold"><span>合計（税込）</span><span>{yen(t.gross)}</span></div>}
      </Card>
      <div className="grid grid-cols-1 gap-1 text-sm">
        <span>受領者（請求書の宛名・自動）</span>
        <div className="flex min-h-12 items-center rounded-lg border border-line bg-surface px-3 font-semibold">{c.billTo ?? c.name}</div>
      </div>
      <label className="grid grid-cols-1 gap-1 text-sm">受け取った方のお名前（任意）<input name="receiverPerson" maxLength={40} className={input} placeholder="例：青木（空欄でも可）" autoComplete="off" /></label>
      <SignaturePad />
      <p className="text-xs text-muted">サインは受領確認の記録です。サイン後に明細が変更された場合、このサインは流用されません。</p>
      <div className="safe-b fixed inset-x-0 bottom-14 z-10 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0">
        <ConfirmSubmit full pendingText="納品書を作成中…" confirm={{ title: "サインを確定して納品書を発行しますか？", points: ["受領サインと受領者名を記録します", "納品完了となり、納品書（PDF）が発行されます", "使用した材料が在庫から差し引かれ、委託費が確定します"], irreversible: true, note: "誤りがあった場合は管理者が訂正版を発行します", ok: "サインを確定する" }}>✔ サインを確定して納品書を発行</ConfirmSubmit>
      </div>
    </ActionForm>
  );
}
