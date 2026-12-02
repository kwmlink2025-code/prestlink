import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { resolvePrice } from "@/lib/pricing";
import { Card, btnPrimary, input } from "@/components/ui";
import { yen } from "@/lib/money";
import { createRequest } from "@/app/actions";

export default async function Req() {
  await connection(); // 実行時データ(デモのインメモリDB/現在日付)
  const [services, rules, customers] = await Promise.all([repo.items("service"), repo.priceRules(), repo.customers()]);
  const sessionCustomerId = (await requireSession()).customerId;
  const c = customers.find((x) => x.id === sessionCustomerId)!;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form action={createRequest} className="grid gap-4 pb-24">
      <label className="grid gap-1 text-sm">店舗<select name="branch" className={input}>{c.branches.map((b) => <option key={b}>{b}</option>)}</select></label>
      <label className="grid gap-1 text-sm">施工メニュー（御社価格・税抜）
        <select name="itemId" required className={input}>{services.map((s) => { const p = resolvePrice(s, rules, { customerId: c.id, branchId: c.branches[0], date: today }); return <option key={s.id} value={s.id}>{s.name} — {yen(p.unitPrice)}</option>; })}</select></label>
      <label className="grid gap-1 text-sm">車種<input name="vehicle" required className={input} placeholder="例：プリウス" /></label>
      <label className="grid gap-1 text-sm">登録番号<input name="plate" className={input} placeholder="例：横浜 300 あ 12-34" /></label>
      <label className="grid gap-1 text-sm">希望施工日<input name="date" type="date" required min={today} className={input} /></label>
      <label className="grid gap-1 text-sm">特記事項<textarea name="note" rows={3} className={input} /></label>
      <Card className="text-xs text-muted">送信後、担当者の確認・日程調整が行われ、確定時にご連絡します。</Card>
      <div className="safe-b fixed inset-x-0 bottom-14 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0"><button className={`${btnPrimary} w-full`}>この内容で依頼する</button></div>
    </form>
  );
}
