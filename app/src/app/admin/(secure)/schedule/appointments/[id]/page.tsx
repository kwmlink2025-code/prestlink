import { connection } from "next/server";
import { notFound } from "next/navigation";
import { repo } from "@/lib/repo";
import { PageHeader } from "@/components/ui";
import { AppointmentForm } from "@/components/AppointmentForm";

export default async function EditAppointment(props: PageProps<"/admin/schedule/appointments/[id]">) {
  await connection();
  const { id } = await props.params;
  const [a, partners, customers] = await Promise.all([repo.appointment(id), repo.partners(), repo.customers()]);
  if (!a) notFound();
  return (
    <>
      <PageHeader title="予定の詳細・変更" back={{ href: `/admin/schedule?view=day&date=${a.date}`, label: "予定カレンダーに戻る" }} />
      <AppointmentForm appt={a} partners={partners} customers={customers} defaultDate={a.date} />
    </>
  );
}
