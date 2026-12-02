import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import Link from "next/link";
import { repo } from "@/lib/repo";
import { Card, StatusBadge } from "@/components/ui";
import { yen } from "@/lib/money";

export default async function Requests() {
  await connection(); // 実行時データ(デモのインメモリDB/現在日付)
  const mine = await repo.orders({ partnerId: (await requireSession()).partnerId });
  return <div className="grid gap-2">{mine.map((o) => (
    <Link key={o.id} href={`/partner/requests/${o.id}`}><Card className="flex items-center justify-between"><div><div className="font-semibold">{o.date} {o.startTime}–{o.endTime}</div><div className="text-sm text-muted">{o.vehicle} ・ {yen(o.feeSnapshot ?? 0)}</div></div><StatusBadge s={o.status} /></Card></Link>))}</div>;
}
