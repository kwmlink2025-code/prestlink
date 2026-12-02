import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { repo } from "@/lib/repo";
import { Card, btnPrimary, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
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
    <ActionForm action={signDelivery} className="grid gap-4 pb-32">
      <input type="hidden" name="id" value={id} />
      <Card>
        <div className="mb-1 text-sm text-muted">ご確認ください（受領者の方に画面をお見せください）</div>
        <div className="font-semibold">{c.name} {o.branchName}</div>
        <div className="text-sm text-muted">{o.vehicle}（{o.plate}）</div>
        <ul className="mt-2 grid gap-1 text-sm">{o.lines.map((l) => <li key={l.itemId} className="flex justify-between"><span>{items.find((i) => i.id === l.itemId)?.name} ×{l.qty}</span>{c.showAmountsOnNote && <span>{yen(l.unitPrice * l.qty)}</span>}</li>)}</ul>
        {c.showAmountsOnNote && <div className="mt-2 flex justify-between border-t border-line pt-2 font-bold"><span>合計（税込）</span><span>{yen(t.gross)}</span></div>}
      </Card>
      <label className="grid gap-1 text-sm">受領者名<input name="receiverName" required className={input} placeholder="例：青木 太郎" autoComplete="off" /></label>
      <SignaturePad />
      <p className="text-xs text-muted">サインは受領確認の記録です。サイン後に明細が変更された場合、このサインは流用されません。</p>
      <div className="safe-b fixed inset-x-0 bottom-14 z-10 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0">
        <SubmitButton className={`${btnPrimary} w-full`} pendingText="納品書を作成中…">サインして納品書を発行</SubmitButton>
      </div>
    </ActionForm>
  );
}
