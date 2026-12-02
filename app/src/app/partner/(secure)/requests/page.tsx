import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import Link from "next/link";
import { repo } from "@/lib/repo";
import { Card, StatusBadge, PageHeader, FilterTabs, Empty } from "@/components/ui";
import { yen } from "@/lib/money";
import { fmtMD } from "@/lib/dates";
import type { Order } from "@/lib/domain";

const TABS: [string, string, (o: Order) => boolean][] = [
  ["pending", "回答待ち", (o) => o.assignment === "pending"],
  ["active", "予定・作業中", (o) => o.assignment === "approved" && !["delivered", "cancelled"].includes(o.status)],
  ["done", "完了", (o) => o.status === "delivered"],
  ["all", "すべて", () => true],
];
export default async function Requests(props: PageProps<"/partner/requests">) {
  await connection();
  const sp = await props.searchParams;
  const mine = (await repo.orders({ partnerId: (await requireSession()).partnerId })).filter((o) => o.assignment !== "declined");
  const tab = TABS.some(([k]) => k === sp.tab) ? String(sp.tab) : mine.some(TABS[0][2]) ? "pending" : "active";
  const list = mine.filter(TABS.find(([k]) => k === tab)![2]).sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
  return (
    <>
      <PageHeader title="作業依頼" desc="依頼を押すと、内容の確認と次の操作（回答・作業開始・報告）ができます。" />
      <FilterTabs label="絞り込み" items={TABS.map(([k, l, p]) => ({ href: `?tab=${k}`, label: l, count: mine.filter(p).length, active: tab === k }))} />
      <div className="grid grid-cols-1 gap-2">
        {list.length === 0 && <Empty>該当する依頼はありません</Empty>}
        {list.map((o) => (
          <Link key={o.id} href={`/partner/requests/${o.id}`}>
            <Card className={`flex items-center justify-between gap-2 hover:bg-surface2 ${o.assignment === "pending" ? "border-accent" : ""}`}>
              <div className="min-w-0"><div className="font-semibold">{o.date ? fmtMD(o.date) : "日程未定"} {o.startTime}–{o.endTime}</div><div className="truncate text-sm text-muted">{o.vehicle} ・ {o.place}</div><div className="text-xs text-muted">委託費 {yen(o.feeSnapshot ?? 0)}（税抜）</div></div>
              <StatusBadge s={o.status} />
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
