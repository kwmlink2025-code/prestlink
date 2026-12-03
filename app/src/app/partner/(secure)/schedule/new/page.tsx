import { connection } from "next/server";
import { PageHeader } from "@/components/ui";
import { AppointmentForm } from "@/components/AppointmentForm";
import { todayJST } from "@/lib/dates";

export default async function NewAppointment(props: PageProps<"/partner/schedule/new">) {
  await connection();
  const sp = await props.searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(sp.date)) ? String(sp.date) : todayJST();
  return (
    <>
      <PageHeader title="予定を追加" desc="施工以外の予定や、受付できない時間（私用など）を登録します。この時間は予約を受け付けません。" back={{ href: "/partner/schedule", label: "予定に戻る" }} />
      <AppointmentForm defaultDate={date} />
    </>
  );
}
