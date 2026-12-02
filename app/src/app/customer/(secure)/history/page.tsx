import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { Card, StatusBadge } from "@/components/ui";
import { yen } from "@/lib/money";
import { totals } from "@/lib/order";

export default async function History() {
  await connection(); // 実行時データ(デモのインメモリDB/現在日付)
  const sess = await requireSession();
  const invoices = (await repo.invoices({ customerId: sess.customerId })).filter((i) => i.status === "issued");
  const [orders, items, docs] = await Promise.all([repo.orders({ customerId: (await requireSession()).customerId }), repo.items(), repo.docs({ customerId: (await requireSession()).customerId })]);
  return <div className="grid gap-2">
    {invoices.length > 0 && <Card><div className="mb-2 text-sm font-semibold text-silver">請求書</div>{invoices.map((i) => <a key={i.id} href={`/api/invoices/${i.id}/pdf`} target="_blank" className="flex min-h-11 items-center justify-between text-sm"><span>{i.no}（期限 {i.dueDate}）</span><span>{yen(i.gross)} PDF ›</span></a>)}</Card>}{orders.map((o) => (
    <Card key={o.id} className="flex items-center justify-between gap-3"><div className="min-w-0"><div className="text-xs text-muted">{o.no}</div><div className="truncate font-semibold">{o.lines.map((l) => `${items.find((i) => i.id === l.itemId)?.name} ×${l.qty}`).join("、")}</div><div className="text-sm text-muted">{o.date} ・ {yen(totals(o).net)}</div></div><div className="shrink-0 text-right"><StatusBadge s={o.status} />{docs.filter((d) => d.orderId === o.id).map((d) => <a key={d.id} href={`/api/documents/${d.id}/pdf`} target="_blank" className="mt-1 block text-xs text-silver underline">納品書PDF</a>)}</div></Card>))}</div>;
}
