import { connection } from "next/server";
import { requireSession } from "@/lib/auth";
import { repo } from "@/lib/repo";
import { PageHeader } from "@/components/ui";
import { Calendar, type CalView } from "@/components/Calendar";
import { toEvents } from "@/lib/events";
import { todayJST } from "@/lib/dates";

const VIEWS = ["month", "week", "day", "list"];
export default async function PartnerSchedule(props: PageProps<"/partner/schedule">) {
  await connection();
  const sp = await props.searchParams;
  const view = VIEWS.includes(String(sp.view)) ? (sp.view as CalView) : undefined;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(sp.date)) ? String(sp.date) : undefined;
  const pid = (await requireSession()).partnerId;
  const [orders, customers] = await Promise.all([repo.orders({ partnerId: pid }), repo.customers()]);
  // 自分が担当する施工のみ(辞退したものは表示しない)。販売価格は渡さない。
  const mine = orders.filter((o) => o.kind === "service" && o.assignment !== "declined");
  const events = toEvents(mine, { customers, hrefFor: (o) => `/partner/requests/${o.id}` }).map((e) => ({ ...e, assigneeId: undefined }));
  return (
    <>
      <PageHeader title="予定" desc="担当する作業の予定です。押すと作業の詳細へ移動します。⏳は回答待ち（未確定）です。" />
      <Calendar key={`${view}-${date}`} events={events} today={todayJST()} initialView={view} initialDate={date} kinds={["service"]} emptyText="担当する作業はありません" />
    </>
  );
}
