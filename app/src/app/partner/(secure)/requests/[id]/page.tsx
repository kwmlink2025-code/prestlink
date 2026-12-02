import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { repo } from "@/lib/repo";
import { Card, PageHeader, Row, StatusBadge, btnPrimary, btnGhost } from "@/components/ui";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { yen } from "@/lib/money";
import { fmtYMD } from "@/lib/dates";
import { respond, startWork } from "@/app/actions";

export default async function Req(props: PageProps<"/partner/requests/[id]">) {
  await connection();
  const { id } = await props.params;
  const o = await repo.order(id);
  if (!o || o.partnerId !== (await requireSession()).partnerId) notFound(); // 他提携先の依頼は閲覧不可
  const item = (await repo.items()).find((i) => i.id === o.lines[0].itemId)!;
  const docs = await repo.docs({ orderId: o.id });
  const when = `${o.date ? fmtYMD(o.date) : "日程未定"} ${o.startTime ?? ""}–${o.endTime ?? ""}`;
  return (
    <>
      <PageHeader title={`作業依頼 ${o.no}`} back={{ href: "/partner/requests", label: "作業依頼の一覧へ戻る" }} />
      <Card className="mb-4 grid grid-cols-1 gap-1">
        <div className="flex items-center justify-between gap-2"><span className="text-xl font-bold">{when}</span><StatusBadge s={o.status} /></div>
        <Row k="場所" v={o.place ?? "—"} />
        <Row k="車両" v={`${o.vehicle}（${o.plate}）`} />
        <Row k="施工内容" v={item.name} />
        <Row k="委託費（税抜）" v={yen(o.feeSnapshot ?? 0)} strong />
        {o.note && <div className="mt-1 rounded-md bg-surface2 p-2 text-sm">備考：{o.note}</div>}
        <div className="text-xs text-muted">※販売価格や、他の提携先の条件は表示されません</div>
      </Card>
      <div className="h-40 md:hidden" aria-hidden />
      {o.assignment === "pending" ? (
        <form action={respond} className="safe-b fixed inset-x-0 bottom-14 z-10 grid grid-cols-2 gap-2 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0">
          <input type="hidden" name="id" value={o.id} />
          <ConfirmSubmit full tone="ghost" name="res" value="declined" hint="この日時は担当できない"
            confirm={{ title: "この依頼を辞退しますか？", points: ["依頼を辞退したことを管理者に伝えます", "この依頼は一覧から消えます"], irreversible: true, ok: "辞退する" }}>✕ 辞退する</ConfirmSubmit>
          <ConfirmSubmit full name="res" value="approved" hint="この日時で担当する"
            confirm={{ title: "この依頼を引き受けますか？", points: [`${when} の作業を担当することが確定します`, `委託費 ${yen(o.feeSnapshot ?? 0)}（税抜）で確定します`, "予定カレンダーに「確定」として表示されます"], ok: "引き受ける" }}>✔ 引き受ける</ConfirmSubmit>
        </form>
      ) : (
        <div className="safe-b fixed inset-x-0 bottom-14 z-10 grid grid-cols-1 gap-2 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0">
          {o.status === "confirmed" && (
            <form action={startWork}><input type="hidden" name="id" value={o.id} />
              <ConfirmSubmit full hint="現場に着いて作業を始めるときに押します"
                confirm={{ title: "作業を開始しますか？", points: ["開始時刻を記録し、状態を「施工中」にします", "このあと完了報告（写真・材料）の入力に進みます"], ok: "作業を開始する" }}>▶ 作業を開始する</ConfirmSubmit>
            </form>
          )}
          {o.status === "in_progress" && <Link href={`/partner/work/${o.id}`} className={btnPrimary}>📷 完了報告を入力する（写真・材料）</Link>}
          {o.status === "awaiting_receipt" && <Link href={`/partner/work/${o.id}/sign`} className={btnPrimary}>✍ お客様に受領サインをもらう</Link>}
          {docs.map((d) => <a key={d.id} href={`/api/documents/${d.id}/pdf`} target="_blank" className={btnGhost}>📄 納品書 {d.no} を開く（PDF）</a>)}
          {o.status === "delivered" && docs.length === 0 && <div className="text-center text-sm text-muted">✔ 納品完了</div>}
        </div>
      )}
    </>
  );
}
