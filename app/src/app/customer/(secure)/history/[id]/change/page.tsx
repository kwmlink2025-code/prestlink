import { connection } from "next/server";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { repo } from "@/lib/repo";
import { PageHeader, Notice } from "@/components/ui";
import { ChangeForm } from "@/components/ChangeForm";
import { canChange } from "@/lib/change";
import { todayJST } from "@/lib/dates";

export default async function CustomerChange(props: PageProps<"/customer/history/[id]/change">) {
  await connection();
  const { id } = await props.params;
  const s = await requireSession();
  const [o, items] = await Promise.all([repo.order(id), repo.items()]);
  if (!o || o.customerId !== s.customerId) notFound();
  const name = (i: string) => items.find((x) => x.id === i);
  return (
    <>
      <PageHeader title="依頼内容の変更" desc={`${o.no} ・ ${o.branchName}`} back={{ href: "/customer/history", label: "履歴へ戻る" }} />
      {!canChange(o) || o.changePending
        ? <Notice tone="warn">{o.changePending ? "承認待ちの変更申請があります。処理が終わるまで、次の変更は申請できません。" : "この依頼は、施工が始まった、または終了しているため、画面から変更できません。お手数ですが担当者へご連絡ください。"}</Notice>
        : <ChangeForm area="customer" today={todayJST()} requestKey={randomUUID()} backHref="/customer/history" order={{
          id: o.id, no: o.no, kind: o.kind, vehicle: o.vehicle ?? "", plate: o.plate ?? "", vin: o.request?.vin ?? "", requesterName: o.request?.requesterName ?? "", placeNote: o.request?.placeNote ?? "",
          note: o.note ?? "", desiredDeadline: o.request?.desiredDeadline ?? "", date: o.date ?? "", startTime: o.startTime ?? "", hasRequest: !!o.request,
          lines: o.lines.map((l) => ({ itemId: l.itemId, name: name(l.itemId)?.name ?? "", unit: name(l.itemId)?.unit ?? "", qty: l.qty, deliveredQty: l.deliveredQty, unitPrice: l.unitPrice })),
        }} />}
    </>
  );
}
