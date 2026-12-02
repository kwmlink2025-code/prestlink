import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { Card, Section, PageHeader } from "@/components/ui";
import { yen } from "@/lib/money";

export default async function Results() {
  await connection();
  const pid = (await requireSession()).partnerId;
  const sts = (await repo.statements({ partnerId: pid })).filter((x) => x.status === "issued" || x.status === "paid");
  const [pay, orders, docs] = await Promise.all([repo.payables(pid), repo.orders({ partnerId: (await requireSession()).partnerId }), repo.docs()]);
  const mine = docs.filter((d) => orders.some((o) => o.id === d.orderId));
  const total = pay.reduce((s, p) => s + p.amountNet, 0);
  return (
    <>
      <PageHeader title="実績・支払" desc="確定した委託費、支払明細書、発行した納品書です。押すとPDFが開きます。" />
      <Section title="委託費（確定分・税抜）"><Card><div className="text-2xl font-bold">{yen(total)}</div><div className="text-xs text-muted">{pay.length}件。</div></Card></Section>
      <Section title="支払明細書">
        {sts.length === 0 && <Card className="text-muted">まだありません</Card>}
        {sts.map((x) => <a key={x.id} href={`/api/statements/${x.id}/pdf`} target="_blank"><Card className="flex justify-between"><span>{x.no}<span className="block text-xs text-muted">{x.status === "paid" ? `支払済 ${x.paidAt}` : "支払予定"}</span></span><span>{yen(x.total)} PDF ›</span></Card></a>)}
      </Section>
      <Section title="発行した納品書">
        {mine.length === 0 && <Card className="text-muted">まだありません</Card>}
        {mine.map((d) => <a key={d.id} href={`/api/documents/${d.id}/pdf`} target="_blank"><Card className="flex justify-between"><span>{d.no}</span><span className="text-silver">PDF ›</span></Card></a>)}
      </Section>
    </>
  );
}
