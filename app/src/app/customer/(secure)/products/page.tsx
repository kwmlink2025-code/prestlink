import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import { randomUUID } from "node:crypto";
import { repo } from "@/lib/repo";
import { resolvePrice } from "@/lib/pricing";
import { Card, btnPrimary, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { placeOrder } from "@/app/actions";
import { yen } from "@/lib/money";

export default async function Products() {
  await connection();
  const [products, rules, customers, stock] = await Promise.all([repo.items("product"), repo.priceRules(), repo.customers(), repo.stock()]);
  const today = new Date().toISOString().slice(0, 10);
  const sessionCustomerId = (await requireSession()).customerId;
  const c = customers.find((x) => x.id === sessionCustomerId)!;
  return (
    <ActionForm action={placeOrder} className="grid gap-3 pb-28">
      <input type="hidden" name="requestKey" value={randomUUID()} />
      {products.map((p) => {
        const r = resolvePrice(p, rules, { customerId: c.id, branchId: c.branches[0], date: today });
        const avail = stock.find((s) => s.item.id === p.id)?.available ?? 0;
        return (
          <Card key={p.id} className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate font-semibold">{p.name}</div>
              <div className="text-sm text-muted"><s>定価 {yen(p.listPrice)}</s></div>
              <div className="text-lg font-bold">{yen(r.unitPrice)} <span className="text-xs font-normal text-muted">税抜/{p.unit}</span></div>
              <div className="text-xs">{avail > 0 ? "✔ 在庫あり" : "△ 取り寄せ（納期はご連絡）"}</div>
            </div>
            <label className="shrink-0 text-center text-xs text-muted">数量
              <input name={`qty_${p.id}`} type="number" inputMode="numeric" min={0} max={9999} defaultValue={0} className={`${input} !w-20 text-center`} aria-label={`${p.name}の数量`} />
            </label>
          </Card>
        );
      })}
      <Card className="grid gap-3">
        <label className="grid gap-1 text-sm">納品先<select name="branch" className={input}>{c.branches.map((b) => <option key={b}>{b}</option>)}</select></label>
        <label className="grid gap-1 text-sm">納品希望日<input name="date" type="date" min={today} required className={input} /></label>
        <label className="grid gap-1 text-sm">配送方法<select name="method" className={input}><option value="own">自社配達</option><option value="courier">宅配便</option></select></label>
        <label className="grid gap-1 text-sm">備考<textarea name="note" rows={2} className={input} /></label>
      </Card>
      <div className="safe-b fixed inset-x-0 bottom-14 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0">
        <SubmitButton className={`${btnPrimary} w-full`} pendingText="注文を送信中…">この内容で注文する</SubmitButton>
      </div>
    </ActionForm>
  );
}
