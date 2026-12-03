import { connection } from "next/server";
import Link from "next/link";
import { repo } from "@/lib/repo";
import { PageHeader, Section, LinkCard } from "@/components/ui";
import { Calendar, type CalView } from "@/components/Calendar";
import { toEvents, appointmentEvents, shiftEvents } from "@/lib/events";
import { addDays, todayJST } from "@/lib/dates";

const VIEWS = ["month", "week", "day", "list"];
export default async function Schedule(props: PageProps<"/admin/schedule">) {
  await connection();
  const sp = await props.searchParams;
  const view = VIEWS.includes(String(sp.view)) ? (sp.view as CalView) : undefined;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(sp.date)) ? String(sp.date) : undefined;
  const today = todayJST();
  const [orders, customers, partners, appointments, shifts] = await Promise.all([repo.orders(), repo.customers(), repo.partners(), repo.appointments(), repo.shifts({ from: addDays(today, -60), to: addDays(today, 120) })]);
  const pName = (id: string) => partners.find((p) => p.id === id)?.name ?? id;
  const events = [
    ...toEvents(orders, { customers, partners, hrefFor: (o) => `/admin/orders/${o.id}` }),
    ...appointmentEvents(appointments, (a) => `/admin/schedule/appointments/${a.id}`),
    ...shiftEvents(shifts, (s) => `/admin/shifts?partner=${s.partnerId}`, pName),
  ];
  const undecided = orders.filter((o) => o.kind === "service" && !["delivered", "cancelled"].includes(o.status) && (!o.date || !o.startTime || !o.partnerId));
  const conflicts = events.filter((e) => e.conflict && !e.cancelled).length;
  const btn = "flex min-h-10 items-center rounded-md border border-line px-3 text-sm";
  return (
    <>
      <PageHeader title="予定カレンダー" desc="施工・納品・商談などの予定。予定を押すと詳細に移動します。シフトは「絞り込み」で表示できます。">
        <Link href="/admin/shifts" className={btn}>🕘 シフト管理</Link>
        <Link href={`/admin/schedule/new${date ? `?date=${date}` : ""}`} className={`${btn} border-accent bg-accent font-semibold text-white`}>＋ 予定を追加</Link>
      </PageHeader>
      {(undecided.length > 0 || conflicts > 0) && (
        <Section title="先に決めること">
          {conflicts > 0 && <LinkCard href="?view=list" title={`時間が重なっている予定が ${conflicts} 件あります`} desc="一覧表示で ⚠ の付いた予定を確認し、時間か担当者を変更してください" alert />}
          {undecided.map((o) => <LinkCard key={o.id} href={`/admin/orders/${o.id}#assign`} title={`日程・担当が未定：${o.vehicle ?? o.no}`} desc={`${o.no} ・ ${customers.find((c) => c.id === o.customerId)?.name ?? ""} ・ 希望日 ${o.date ?? "未定"} ・ 押して担当を決める`} badge="未定" alert />)}
        </Section>
      )}
      <Calendar key={`${view}-${date}`} events={events} assignees={[{ id: "admin", name: "自分(管理者)" }, ...partners.map((p) => ({ id: p.id, name: p.name }))]} today={today} initialView={view} initialDate={date}
        kinds={["service", "product", "meeting", "shift"]} initialKinds={["service", "product", "meeting"]} />
    </>
  );
}
