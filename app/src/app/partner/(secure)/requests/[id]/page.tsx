import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { repo } from "@/lib/repo";
import { Card } from "@/components/ui";
import { btnPrimary, btnGhost } from "@/components/ui";
import { yen } from "@/lib/money";
import { respond, startWork } from "@/app/actions";
import Link from "next/link";

export default async function Req(props: PageProps<"/partner/requests/[id]">) {
  await connection(); // 実行時データ(デモのインメモリDB/現在日付)
  const { id } = await props.params;
  const o = await repo.order(id);
  if (!o || o.partnerId !== (await requireSession()).partnerId) notFound(); // 他提携先の依頼は閲覧不可
  const item = (await repo.items()).find((i) => i.id === o.lines[0].itemId)!;
  const docs = await repo.docs({ orderId: o.id });
  return (
    <>
      <Card className="mb-24">
        <div className="text-sm text-muted">作業依頼 {o.no}</div>
        <div className="my-1 text-xl font-bold">{o.date} {o.startTime}–{o.endTime}</div>
        <div>{o.place}</div>
        <div className="mt-2 text-sm">車両: {o.vehicle}（{o.plate}）</div>
        <div className="text-sm">施工: {item.name}</div>
        <div className="mt-2 text-lg font-semibold">委託費 {yen(o.feeSnapshot ?? 0)} <span className="text-xs font-normal text-muted">税抜</span></div>
        <div className="text-xs text-muted">※販売価格・他の提携先の条件は表示されません</div>
      </Card>
      {o.assignment === "pending" ? (
        <form action={respond} className="safe-b fixed inset-x-0 bottom-14 z-10 grid grid-cols-2 gap-2 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0">
          <input type="hidden" name="id" value={o.id} />
          <button name="res" value="declined" className={btnGhost}>辞退</button>
          <button name="res" value="approved" className={btnPrimary}>承認</button>
        </form>
      ) : (
        <div className="safe-b fixed inset-x-0 bottom-14 z-10 grid gap-2 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0">
          {o.status === "confirmed" && <form action={startWork}><input type="hidden" name="id" value={o.id} /><button className={`${btnPrimary} w-full`}>作業を開始する</button></form>}
          {o.status === "in_progress" && <Link href={`/partner/work/${o.id}`} className={btnPrimary}>完了報告を入力する</Link>}
          {o.status === "awaiting_receipt" && <Link href={`/partner/work/${o.id}/sign`} className={btnPrimary}>受領サインを取得する</Link>}
          {docs.map((d) => <a key={d.id} href={`/api/documents/${d.id}/pdf`} target="_blank" className={btnGhost}>納品書 {d.no}（PDF）</a>)}
          {o.status === "delivered" && docs.length === 0 && <div className="text-center text-sm text-muted">納品完了</div>}
        </div>
      )}
    </>
  );
}
