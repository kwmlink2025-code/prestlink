import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { PageHeader } from "@/components/ui";
import { AppointmentForm } from "@/components/AppointmentForm";
import { todayJST } from "@/lib/dates";

export default async function NewAppointment(props: PageProps<"/admin/schedule/new">) {
  await connection();
  const sp = await props.searchParams;
  const [partners, customers] = await Promise.all([repo.partners(), repo.customers()]);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(sp.date)) ? String(sp.date) : todayJST();
  return (
    <>
      <PageHeader title="予定を追加" desc="商談・訪問・打合せなど、施工以外の予定を登録します。" back={{ href: "/admin/schedule", label: "予定カレンダーに戻る" }} />
      <AppointmentForm partners={partners} customers={customers} defaultDate={date} />
    </>
  );
}
