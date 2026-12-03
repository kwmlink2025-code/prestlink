import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { PageHeader } from "@/components/ui";
import { ShiftManager } from "@/components/ShiftManager";

export default async function AdminShifts(props: PageProps<"/admin/shifts">) {
  await connection();
  const sp = await props.searchParams;
  const partners = await repo.partners();
  const pid = partners.some((p) => p.id === sp.partner) ? String(sp.partner) : partners[0]?.id;
  return (
    <>
      <PageHeader title="シフト管理" desc="提携先ごとの受付可能な時間です。提携先本人も自分の画面から登録できます。" back={{ href: "/admin/schedule", label: "予定カレンダーに戻る" }} />
      {pid && <ShiftManager partnerId={pid} partners={partners.map((p) => ({ id: p.id, name: p.name }))} basePath="/admin/shifts" />}
    </>
  );
}
