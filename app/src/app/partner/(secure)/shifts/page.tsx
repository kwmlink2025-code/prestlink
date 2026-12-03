import { connection } from "next/server";
import { requireSession } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { ShiftManager } from "@/components/ShiftManager";

export default async function PartnerShifts() {
  await connection();
  const pid = (await requireSession()).partnerId;
  return (
    <>
      <PageHeader title="シフト" desc="施工を受けられる日と時間を登録します。この時間の中で、取引先が予約できます。" back={{ href: "/partner/schedule", label: "予定に戻る" }} />
      <ShiftManager partnerId={pid} basePath="/partner/shifts" />
    </>
  );
}
