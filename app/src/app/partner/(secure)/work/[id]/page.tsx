import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { repo } from "@/lib/repo";
import { WorkWizard } from "@/components/WorkWizard";
import { submitWorkReport } from "@/app/actions";

export default async function Work(props: PageProps<"/partner/work/[id]">) {
  await connection();
  const { id } = await props.params;
  const o = await repo.order(id);
  if (!o || o.partnerId !== (await requireSession()).partnerId) notFound();
  if (o.status === "awaiting_receipt") redirect(`/partner/work/${id}/sign`);
  if (o.status !== "in_progress") redirect(`/partner/requests/${id}`);
  const items = await repo.items();
  const svc = items.find((i) => i.id === o.lines[0].itemId)!;
  const mats = (svc.stdMaterials ?? []).map((m) => { const it = items.find((i) => i.id === m.itemId)!; return { itemId: m.itemId, name: it.name, unit: it.unit, std: m.qty }; });
  return (
    <>
      <div className="mb-3 rounded-lg border border-line bg-surface p-3 text-sm"><b>{svc.name}</b><div className="text-muted">{o.vehicle}（{o.plate}）</div></div>
      <WorkWizard id={id} mats={mats} action={submitWorkReport} />
    </>
  );
}
