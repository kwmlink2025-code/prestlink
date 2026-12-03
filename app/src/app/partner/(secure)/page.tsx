import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import Link from "next/link";
import { repo } from "@/lib/repo";
import { Card, Section, StatTile, LinkCard, Empty, StatusBadge } from "@/components/ui";
import { yen } from "@/lib/money";
import { addDays, fmtMD, monthJST, relDay, todayJST } from "@/lib/dates";
import type { Order } from "@/lib/domain";

/** その作業で次に押すボタン(提携先の画面での遷移先) */
const nextAction = (o: Order) =>
  o.assignment === "pending" ? { href: `/partner/requests/${o.id}`, label: "依頼に回答する" }
  : o.status === "confirmed" ? { href: `/partner/requests/${o.id}`, label: "作業を開始する" }
  : o.status === "in_progress" ? { href: `/partner/work/${o.id}`, label: "完了報告を入力する" }
  : o.status === "awaiting_receipt" ? { href: `/partner/work/${o.id}/sign`, label: "受領サインをもらう" }
  : { href: `/partner/requests/${o.id}`, label: "詳細を見る" };

export default async function PartnerHome() {
  await connection();
  const today = todayJST();
  const pid = (await requireSession()).partnerId;
  const [mine, pay, sts, shifts] = await Promise.all([repo.orders({ partnerId: pid }), repo.payables(pid), repo.statements({ partnerId: pid }), repo.shifts({ partnerId: pid, from: today, to: addDays(today, 13) })]);
  const live = mine.filter((o) => o.status !== "cancelled" && o.assignment !== "declined");
  const pending = live.filter((o) => o.assignment === "pending");
  const todays = live.filter((o) => o.date === today && o.assignment === "approved").sort((a, b) => (a.startTime ?? "").localeCompare(b.startTime ?? ""));
  const inProgress = live.filter((o) => o.status === "in_progress" || o.status === "awaiting_receipt");
  const week = live.filter((o) => o.assignment === "approved" && o.date && o.date > today && o.date <= addDays(today, 7) && o.status !== "delivered").sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`));
  const monthFee = pay.filter((p) => p.deliveredOn.startsWith(monthJST())).reduce((a, p) => a + p.amountNet, 0);
  const unpaid = sts.filter((s) => s.status === "issued").reduce((a, s) => a + s.total, 0);
  const focus = [...inProgress, ...todays.filter((o) => o.status === "confirmed")][0];
  return (
    <>
      <p className="mb-3 text-sm text-muted">{fmtMD(today)} ・ 押すと該当の画面へ移動します</p>
      {focus && (
        <Card className="mb-4 border-accent">
          <div className="text-xs text-muted">いまやること</div>
          <div className="mt-1 text-2xl font-bold">{focus.startTime}–{focus.endTime}</div>
          <div className="font-semibold">{focus.vehicle}（{focus.plate}）</div>
          <div className="text-sm text-muted">{focus.place}</div>
          <Link href={nextAction(focus).href} className="mt-3 flex min-h-12 items-center justify-center rounded-lg bg-accent font-semibold text-white">{nextAction(focus).label} ›</Link>
        </Card>
      )}
      {shifts.length === 0 && <div className="mb-4"><LinkCard href="/partner/shifts" icon="🕘" title="2週間以内のシフトが未登録です" desc="シフトを登録すると、その時間に施工の予約が入るようになります" alert badge="要登録" /></div>}
      <div className="mb-6 grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatTile href="/partner/requests?tab=pending" icon="✉" label="回答待ちの依頼" value={`${pending.length}件`} sub="承認か辞退を選んでください" alert={pending.length > 0} />
        <StatTile href={`/partner/schedule?view=day&date=${today}`} icon="▦" label="本日の作業" value={`${todays.length}件`} sub="今日の予定を開く" />
        <StatTile href="/partner/requests?tab=active" icon="✍" label="報告・サイン待ち" value={`${inProgress.length}件`} sub="完了報告・受領サイン" alert={inProgress.length > 0} />
        <StatTile href="/partner/results" icon="¥" label="今月の委託費（税抜）" value={yen(monthFee)} sub={unpaid > 0 ? `支払予定 ${yen(unpaid)}` : "確定分の合計"} />
      </div>
      <div className="grid grid-cols-1 gap-x-6 md:grid-cols-2">
        <Section title="回答が必要な依頼">
          {pending.length === 0 ? <Empty>✔ 回答待ちの依頼はありません</Empty> : pending.map((o) => <LinkCard key={o.id} href={`/partner/requests/${o.id}`} title={`${o.date ? fmtMD(o.date) : "日程未定"} ${o.startTime ?? ""} ${o.vehicle ?? ""}`} desc={`${o.place ?? ""} ・ 委託費 ${yen(o.feeSnapshot ?? 0)}（税抜）`} badge="回答待ち" alert />)}
        </Section>
        <Section title="本日の作業" more={{ href: `/partner/schedule?view=day&date=${today}`, label: "日表示で見る" }}>
          {todays.length === 0 && <Empty>本日の作業はありません</Empty>}
          {todays.map((o) => (
            <Link key={o.id} href={nextAction(o).href}>
              <Card className="hover:bg-surface2">
                <div className="flex items-center justify-between gap-2"><span className="text-xl font-bold">{o.startTime}–{o.endTime}</span><StatusBadge s={o.status} /></div>
                <div className="font-semibold">{o.vehicle}</div>
                <div className="text-sm text-muted">{o.place} ・ 委託費 {yen(o.feeSnapshot ?? 0)}（税抜）</div>
                <div className="mt-1 text-sm text-silver">次：{nextAction(o).label} ›</div>
              </Card>
            </Link>
          ))}
        </Section>
      </div>
      <Section title="これから1週間の予定" more={{ href: "/partner/schedule?view=week", label: "週表示で見る" }}>
        {week.length === 0 && <Empty>予定はありません</Empty>}
        {week.map((o) => <LinkCard key={o.id} href={`/partner/requests/${o.id}`} title={`${relDay(o.date!, today)} ${fmtMD(o.date!)} ${o.startTime}–${o.endTime}`} desc={`${o.vehicle} ・ ${o.place}`} />)}
      </Section>
    </>
  );
}
