import { connection } from "next/server";
import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { repo } from "@/lib/repo";
import { PageHeader } from "@/components/ui";
import { Calendar, type CalView } from "@/components/Calendar";
import { toEvents, appointmentEvents, shiftEvents } from "@/lib/events";
import { addDays, todayJST } from "@/lib/dates";

const VIEWS = ["month", "week", "day", "list"];
export default async function PartnerSchedule(props: PageProps<"/partner/schedule">) {
  await connection();
  const sp = await props.searchParams;
  const view = VIEWS.includes(String(sp.view)) ? (sp.view as CalView) : undefined;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(sp.date)) ? String(sp.date) : undefined;
  const pid = (await requireSession()).partnerId;
  const today = todayJST();
  const [orders, customers, appointments, shifts] = await Promise.all([repo.orders({ partnerId: pid }), repo.customers(), repo.appointments({ ownerType: "partner", ownerId: pid }), repo.shifts({ partnerId: pid, from: addDays(today, -60), to: addDays(today, 120) })]);
  // 自分が担当する施工のみ(辞退したものは表示しない)。販売価格は渡さない。
  const mine = orders.filter((o) => o.kind === "service" && o.assignment !== "declined");
  const events = [
    ...toEvents(mine, { customers, hrefFor: (o) => `/partner/requests/${o.id}` }).map((e) => ({ ...e, assigneeId: undefined })),
    ...appointmentEvents(appointments, (a) => `/partner/schedule/appointments/${a.id}`).map((e) => ({ ...e, assigneeId: undefined })),
    ...shiftEvents(shifts, () => "/partner/shifts").map((e) => ({ ...e, assigneeId: undefined })),
  ];
  const btn = "flex min-h-10 items-center rounded-md border border-line px-3 text-sm";
  return (
    <>
      <PageHeader title="予定" desc="担当する施工・自分の予定・シフトです。押すと詳細へ移動します。⏳は回答待ち（未確定）です。">
        <Link href="/partner/shifts" className={btn}>🕘 シフトを登録</Link>
        <Link href={`/partner/schedule/new${date ? `?date=${date}` : ""}`} className={`${btn} border-accent bg-accent font-semibold text-white`}>＋ 予定を追加</Link>
      </PageHeader>
      <Calendar key={`${view}-${date}`} events={events} today={today} initialView={view} initialDate={date} kinds={["service", "meeting", "shift"]} emptyText="予定はありません" />
    </>
  );
}
