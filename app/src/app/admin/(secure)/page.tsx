import { connection } from "next/server";
import Link from "next/link";
import { repo } from "@/lib/repo";
import { Card, Section, StatTile, StatusBadge, LinkCard, Empty } from "@/components/ui";
import { yen } from "@/lib/money";
import { APPOINTMENT_KIND } from "@/lib/domain";
import { balanceOf } from "@/lib/billing";
import { addDays, endOfMonthJST, fmtMD, monthJST, relDay, todayJST } from "@/lib/dates";

export default async function Dashboard() {
  await connection(); // 実行時データ(現在日付)
  const today = todayJST();
  const month = monthJST();
  const [appts, orders, stock, customers, partners, billable, invoices, statements, cands, sales] = await Promise.all([
    repo.appointments({ from: today, to: addDays(today, 1) }), repo.orders(), repo.stock(), repo.customers(), repo.partners(), repo.billable(endOfMonthJST()), repo.invoices(), repo.statements(), repo.orderCandidates(), repo.sales(),
  ]);
  const cName = (id: string) => customers.find((c) => c.id === id)?.name ?? id;
  const pName = (id?: string) => partners.find((p) => p.id === id)?.name ?? "未割当";
  const live = orders.filter((o) => o.status !== "cancelled");

  const isNew = live.filter((o) => o.status === "new");
  const waitPartner = live.filter((o) => o.assignment === "pending");
  const waitSign = live.filter((o) => o.status === "awaiting_receipt");
  const noAssign = live.filter((o) => o.kind === "service" && o.status !== "delivered" && (!o.partnerId || !o.date || !o.startTime));
  const low = stock.filter((s) => s.available < (s.item.minStock ?? 0));
  const receivable = invoices.filter((i) => i.status === "issued").reduce((s, i) => s + balanceOf(i), 0);
  const drafts = invoices.filter((i) => i.status === "draft").length;
  const unpaidFee = statements.filter((s) => s.status === "issued").reduce((a, s) => a + s.total, 0);
  const monthSales = sales.filter((s) => s.basisDate.startsWith(month)).reduce((a, s) => a + s.net, 0);
  const upcoming = live.filter((o) => o.date && o.date >= today && o.date <= addDays(today, 1) && o.status !== "delivered")
    .sort((a, b) => `${a.date}${a.startTime ?? "99"}`.localeCompare(`${b.date}${b.startTime ?? "99"}`));
  const todayCount = live.filter((o) => o.kind === "service" && o.date === today).length;

  // 要対応リスト: 何が起きていて、次に何をすればよいか
  const todo = [
    ...isNew.map((o) => ({ href: `/admin/orders/${o.id}`, title: `新しい${o.kind === "service" ? "施工依頼" : "商品注文"}：${cName(o.customerId)}`, desc: `${o.no} ・ 次にやること：内容を確認して${o.kind === "service" ? "日程調整へ進める" : "受注を承認する"}` })),
    ...waitSign.map((o) => ({ href: `/admin/orders/${o.id}`, title: `受領サイン待ち：${o.vehicle ?? cName(o.customerId)}`, desc: `${o.no} ・ 担当 ${pName(o.partnerId)} ・ サイン取得で納品書が発行されます` })),
    ...waitPartner.map((o) => ({ href: `/admin/orders/${o.id}`, title: `提携先の回答待ち：${o.vehicle ?? ""}`, desc: `${o.no} ・ ${pName(o.partnerId)} ・ ${o.date ? fmtMD(o.date) : "日程未定"}` })),
    ...low.map((s) => ({ href: "/admin/purchasing", title: `在庫不足：${s.item.name}`, desc: `販売可能 ${s.available}（最低 ${s.item.minStock}） ・ 次にやること：発注書を作る` })),
  ];

  return (
    <>
      <div className="mb-4">
        <p className="text-sm text-muted">{fmtMD(today)} ・ 押すと該当の画面へ移動します</p>
      </div>
      <div className="mb-6 grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatTile href="/admin/orders?f=todo" icon="⚠" label="要対応の案件" value={`${isNew.length + waitSign.length + waitPartner.length}件`} sub={`新規${isNew.length}・サイン待ち${waitSign.length}・回答待ち${waitPartner.length}`} alert={isNew.length + waitSign.length > 0} />
        <StatTile href={`/admin/schedule?view=day&date=${today}`} icon="▦" label="本日の施工" value={`${todayCount}件`} sub="日表示のカレンダーを開く" />
        <StatTile href="/admin/inventory" icon="📦" label="在庫不足" value={`${low.length}品目`} sub={cands.length > 0 ? `発注候補 ${cands.length}件` : "発注候補なし"} alert={low.length > 0} />
        <StatTile href="/admin/orders?f=unassigned" icon="👤" label="日程・担当が未定" value={`${noAssign.length}件`} sub="担当者と時間を決める" alert={noAssign.length > 0} />
        <StatTile href="/admin/billing" icon="¥" label="請求待ち（未請求）" value={`${billable.reduce((a, b) => a + b.count, 0)}件`} sub={drafts > 0 ? `下書き ${drafts}件あり` : "請求書の作成へ"} alert={drafts > 0} />
        <StatTile href="/admin/billing" icon="⏱" label="売掛金残高" value={yen(receivable)} sub="確定済み請求の未入金" />
        <StatTile href="/admin/payouts" icon="⇄" label="未払いの委託費" value={yen(unpaidFee)} sub="発行済み・支払前" />
        <StatTile href="/admin/orders?f=done" icon="📈" label="今月の売上（税抜）" value={yen(monthSales)} sub="納品完了ベース" />
      </div>

      <div className="grid grid-cols-1 gap-x-6 md:grid-cols-2">
        <Section title={`要対応（${todo.length}）`} desc="上から順に処理してください">
          {todo.length === 0 ? <Empty>✔ 要対応はありません</Empty> : todo.slice(0, 8).map((t) => <LinkCard key={t.title + t.href} href={t.href} title={t.title} desc={t.desc} alert />)}
          {todo.length > 8 && <Link href="/admin/orders?f=todo" className="text-sm text-silver underline">ほか {todo.length - 8} 件を見る</Link>}
        </Section>
        <Section title="今日・明日の予定（施工・納品・商談）" more={{ href: "/admin/schedule?view=week", label: "カレンダーで見る" }}>
          {upcoming.length === 0 && appts.filter((a) => a.status !== "cancelled").length === 0 && <Empty>今日・明日の予定はありません</Empty>}
          {appts.filter((a) => a.status !== "cancelled").map((a) => <LinkCard key={a.id} href={`/admin/schedule/appointments/${a.id}`} icon="🗓" title={`${relDay(a.date, today)} ${a.start ? `${a.start}–${a.end} ` : "終日 "}${a.title}`} desc={`${APPOINTMENT_KIND[a.kind]} ・ ${a.ownerType === "admin" ? "自分" : pName(a.ownerId)}${a.place ? ` ・ ${a.place}` : ""}`} />)}
          {upcoming.map((o) => (
            <Link key={o.id} href={`/admin/orders/${o.id}`}>
              <Card className="flex items-center justify-between gap-3 hover:bg-surface2">
                <div className="min-w-0">
                  <div className="text-xs text-muted">{relDay(o.date!, today)} {fmtMD(o.date!)} ・ {o.kind === "service" ? "施工" : "納品"}</div>
                  <div className="truncate font-semibold">{o.startTime ? `${o.startTime}–${o.endTime} ` : ""}{o.vehicle ?? cName(o.customerId)}</div>
                  <div className="truncate text-sm text-muted">{cName(o.customerId)} {o.branchName}{o.kind === "service" && ` ・ 担当 ${pName(o.partnerId)}`}</div>
                </div>
                <StatusBadge s={o.status} />
              </Card>
            </Link>
          ))}
        </Section>
      </div>

      <Section title="よく使う操作">
        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
          <LinkCard href="/admin/schedule/new" icon="🗓" title="商談などの予定を追加" desc="自分や提携先の予定を登録" />
          <LinkCard href="/admin/shifts" icon="🕘" title="シフトを確認・登録" desc="予約を受け付ける時間" />
          <LinkCard href="/admin/billing" icon="¥" title="請求書を作る" desc="締め日までの納品分をまとめる" />
          <LinkCard href="/admin/purchasing" icon="🚚" title="仕入を発注する" desc="発注候補から発注書を作成" />
          <LinkCard href="/admin/inventory" icon="📦" title="入庫・棚卸を記録" desc="在庫数を正しく保つ" />
        </div>
      </Section>
    </>
  );
}
