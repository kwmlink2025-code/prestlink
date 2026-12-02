import { connection } from "next/server";
import Link from "next/link";
import { repo } from "@/lib/repo";
import { Card, StatusBadge } from "@/components/ui";
import { yen } from "@/lib/money";
import { totals } from "@/lib/order";

export default async function Orders() {
  await connection(); // 実行時データ(デモのインメモリDB/現在日付)
  const [orders, customers, items] = await Promise.all([repo.orders(), repo.customers(), repo.items()]);
  return (
    <div className="grid gap-2">
      {orders.map((o) => (
        <Link key={o.id} href={`/admin/orders/${o.id}`}>
          <Card className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs text-muted">{o.kind === "service" ? "施工" : "商品"} ・ {o.no}</div>
              <div className="truncate font-semibold">{customers.find((c) => c.id === o.customerId)?.name} {o.branchName}</div>
              <div className="truncate text-sm text-muted">{o.lines.map((l) => `${items.find((i) => i.id === l.itemId)?.name} ×${l.qty}`).join("、")} ・ {o.date}</div>
            </div>
            <div className="shrink-0 text-right"><div className="font-semibold">{yen(totals(o).net)}</div><StatusBadge s={o.status} /></div>
          </Card>
        </Link>
      ))}
    </div>
  );
}
