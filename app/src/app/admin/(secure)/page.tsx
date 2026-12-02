import { connection } from "next/server";
import Link from "next/link";
import { repo } from "@/lib/repo";
import { Card, Section, StatusBadge } from "@/components/ui";
import { yen } from "@/lib/money";
import { totals } from "@/lib/order";

export default async function Dashboard() {
  await connection(); // 実行時データ(デモのインメモリDB/現在日付)
  const today = new Date().toISOString().slice(0, 10);
  const [orders, stock] = await Promise.all([repo.orders(), repo.stock()]);
  const todays = orders.filter((o) => o.kind === "service" && o.date === today);
  const todo = [
    ...orders.filter((o) => o.status === "new").map((o) => ({ id: o.id, text: `新規受付 ${o.no}`, sub: "内容確認・担当選定が必要" })),
    ...orders.filter((o) => o.assignment === "pending").map((o) => ({ id: o.id, text: `承認待ち ${o.no}`, sub: "提携先の回答待ち" })),
    ...orders.filter((o) => o.status === "awaiting_receipt").map((o) => ({ id: o.id, text: `サイン/受領未完 ${o.no}`, sub: "納品書未発行" })),
  ];
  const low = stock.filter((s) => s.available < (s.item.minStock ?? 0));
  const sales = orders.filter((o) => o.status === "delivered" || o.status === "awaiting_receipt").reduce((s, o) => s + totals(o).net, 0);
  return (
    <>
      <Section title={`要対応（${todo.length + low.length}）`}>
        {todo.map((t) => <Link key={t.text} href={`/admin/orders/${t.id}`}><Card className="border-accent/60"><div className="font-semibold">⚠ {t.text}</div><div className="text-sm text-muted">{t.sub}</div></Card></Link>)}
        {low.map((s) => <Link key={s.item.id} href="/admin/inventory"><Card className="border-accent/60"><div className="font-semibold">📦 在庫不足 {s.item.name}</div><div className="text-sm text-muted">現在庫 {s.onHand} / 引当 {s.reserved} / 販売可能 {s.available}（最低 {s.item.minStock}）</div></Card></Link>)}
        {todo.length + low.length === 0 && <Card className="text-muted">要対応はありません</Card>}
      </Section>
      <Section title={`本日の施工（${todays.length}）`}>
        {todays.map((o) => <Link key={o.id} href={`/admin/orders/${o.id}`}><Card className="flex items-center justify-between"><div><div className="font-semibold">{o.startTime}–{o.endTime} {o.vehicle}</div><div className="text-sm text-muted">{o.place} / 担当 {o.partnerId}</div></div><StatusBadge s={o.status} /></Card></Link>)}
      </Section>
      <Section title="今月の指標（デモ）">
        <div className="grid grid-cols-2 gap-2">
          <Card><div className="text-xs text-muted">売上（納品完了ベース・税抜）</div><div className="text-xl font-bold">{yen(sales)}</div></Card>
          <Card><div className="text-xs text-muted">案件数</div><div className="text-xl font-bold">{orders.length}</div></Card>
        </div>
      </Section>
    </>
  );
}
