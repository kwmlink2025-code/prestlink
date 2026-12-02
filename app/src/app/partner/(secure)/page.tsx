import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import Link from "next/link";
import { repo } from "@/lib/repo";
import { Card, Section } from "@/components/ui";
import { yen } from "@/lib/money";

export default async function PartnerHome() {
  await connection(); // 実行時データ(デモのインメモリDB/現在日付)
  const today = new Date().toISOString().slice(0, 10);
  const mine = await repo.orders({ partnerId: (await requireSession()).partnerId });
  const todays = mine.filter((o) => o.date === today && o.assignment === "approved");
  const pending = mine.filter((o) => o.assignment === "pending");
  return (
    <>
      {pending.length > 0 && <Link href="/partner/requests"><Card className="mb-4 border-accent"><b>⏳ 回答待ちの依頼が {pending.length} 件あります</b></Card></Link>}
      <Section title="本日の作業">
        {todays.length === 0 && <Card className="text-muted">本日の作業はありません</Card>}
        {todays.map((o) => <Card key={o.id}><div className="text-2xl font-bold">{o.startTime}–{o.endTime}</div><div className="mt-1 font-semibold">{o.vehicle}</div><div className="text-sm text-muted">{o.place}</div><div className="mt-1 text-sm">委託費 {yen(o.feeSnapshot ?? 0)}（税抜）</div></Card>)}
      </Section>
    </>
  );
}
