import { connection } from "next/server";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { repo } from "@/lib/repo";
import { PageHeader } from "@/components/ui";
import { AppointmentForm } from "@/components/AppointmentForm";

export default async function EditAppointment(props: PageProps<"/partner/schedule/appointments/[id]">) {
  await connection();
  const { id } = await props.params;
  const a = await repo.appointment(id);
  if (!a || a.ownerType !== "partner" || a.ownerId !== (await requireSession()).partnerId) notFound(); // 自分の予定のみ
  return (
    <>
      <PageHeader title="予定の詳細・変更" back={{ href: `/partner/schedule?view=day&date=${a.date}`, label: "予定に戻る" }} />
      <AppointmentForm appt={a} defaultDate={a.date} />
    </>
  );
}
