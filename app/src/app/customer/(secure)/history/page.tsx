import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { Card, StatusBadge, PageHeader, FilterTabs, Empty, Row } from "@/components/ui";
import { Calendar } from "@/components/Calendar";
import { toEvents } from "@/lib/events";
import { yen } from "@/lib/money";
import { totals } from "@/lib/order";
import { balanceOf } from "@/lib/billing";
import { fmtMD, todayJST } from "@/lib/dates";
import type { Order } from "@/lib/domain";
import { ConfirmRequestCard } from "@/components/ConfirmRequestCard";
import { CONFIRM_LABEL } from "@/lib/request";
import Link from "next/link";
import { ChangeHistory, CHANGED_MSG } from "@/components/ChangeHistory";
import { customerDecideChange } from "@/app/change-actions";
import { canChange } from "@/lib/change";

const TABS: [string, string, (o: Order) => boolean][] = [
  ["active", "進行中", (o) => !["delivered", "cancelled"].includes(o.status)],
  ["service", "施工", (o) => o.kind === "service"],
  ["product", "商品", (o) => o.kind === "product"],
  ["done", "完了", (o) => o.status === "delivered"],
  ["all", "すべて", () => true],
];
export default async function History(props: PageProps<"/customer/history">) {
  await connection();
  const sp = await props.searchParams;
  const cal = sp.view === "calendar";
  const tab = sp.tab === "invoice" || TABS.some(([k]) => k === sp.tab) ? String(sp.tab) : "active";
  const cid = (await requireSession()).customerId;
  const [orders, items, docs, invoicesAll, customers] = await Promise.all([repo.orders({ customerId: cid }), repo.items(), repo.docs({ customerId: cid }), repo.invoices({ customerId: cid }), repo.customers()]);
  const pendingChanges = await repo.pendingChanges({ customerId: cid });
  const invoices = invoicesAll.filter((i) => i.status === "issued");
  const today = todayJST();
  const list = tab === "invoice" ? [] : orders.filter(TABS.find(([k]) => k === tab)![2]).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  return (
    <>
      <PageHeader title="履歴・予定" desc="ご依頼・ご注文の進み具合、請求書、納品書を確認できます。" />
      {sp.done === "request" && <p role="status" className="mb-4 rounded-lg border border-silver p-3 text-sm">✔ 施工依頼を受け付けました。施工スタッフが承認すると「施工確定」になります。</p>}
      {sp.changed && <p role="status" className="mb-4 rounded-lg border border-silver p-3 text-sm">{CHANGED_MSG[String(sp.changed)] ?? ""}</p>}
      {pendingChanges.length > 0 && <div className="mb-3 grid grid-cols-1 gap-2"><h2 className="text-sm font-semibold text-accent">⏳ 変更の承認・確認（{pendingChanges.length}件）</h2><ChangeHistory changes={pendingChanges} viewer="customer" returnTo="/customer/history" decide={customerDecideChange} /></div>}
      {orders.filter((o) => o.confirmation?.state === "pending").map((o) => <div key={o.id} className="mb-3"><ConfirmRequestCard order={o} items={items} /></div>)}
      <FilterTabs label="表示の切り替え" items={[{ href: "?view=list", label: "☰ 一覧", active: !cal }, { href: "?view=calendar", label: "▦ カレンダー", active: cal }]} />
      {cal ? (
        <Calendar events={toEvents(orders, { customers, hideCustomer: true, hrefFor: (o) => `/customer/history?tab=all#o-${o.id}` })} today={today} emptyText="予定はありません" />
      ) : (
        <>
          <FilterTabs label="絞り込み" items={[...TABS.map(([k, l, p]) => ({ href: `?tab=${k}`, label: l, count: orders.filter(p).length, active: tab === k })), { href: "?tab=invoice", label: "請求書", count: invoices.length, active: tab === "invoice" }]} />
          {tab === "invoice" ? (
            <div className="grid grid-cols-1 gap-2">
              {invoices.length === 0 && <Empty>請求書はまだありません</Empty>}
              {invoices.map((i) => (
                <a key={i.id} href={`/api/invoices/${i.id}/pdf`} target="_blank">
                  <Card className={`grid grid-cols-1 gap-1 text-sm hover:bg-surface2 ${balanceOf(i) > 0 && i.dueDate < today ? "border-accent" : ""}`}>
                    <div className="flex justify-between"><b>{i.no}</b><span className="text-silver">📄 PDFを開く ›</span></div>
                    <Row k="ご請求額（税込）" v={yen(i.gross)} />
                    <Row k="お支払い期限" v={`${i.dueDate}${balanceOf(i) > 0 && i.dueDate < today ? "（⚠ 期限超過）" : ""}`} />
                    <Row k="未入金" v={balanceOf(i) > 0 ? yen(balanceOf(i)) : "✔ 入金済み"} strong />
                  </Card>
                </a>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {list.length === 0 && <Empty>該当する履歴はありません</Empty>}
              {list.map((o) => (
                <Card key={o.id} id={`o-${o.id}`} className="grid scroll-mt-20 gap-1 target:border-silver">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs text-muted">{o.kind === "service" ? "🔧 施工" : "🛒 商品"} ・ {o.no} ・ {o.branchName}</div>
                      <div className="font-semibold">{o.vehicle ? `${o.vehicle} ・ ` : ""}{o.lines.map((l) => `${items.find((i) => i.id === l.itemId)?.name} ×${l.qty}`).join("、")}</div>
                      <div className="text-sm text-muted">{o.kind === "service" ? "施工日" : "お届け予定"} {o.date ? fmtMD(o.date) : "調整中"}{o.startTime && ` ${o.startTime}〜`} ・ {yen(totals(o).net)}（税抜）</div>
                    </div>
                    <StatusBadge s={o.status} />
                  </div>
                  {o.changePending && <div className="text-xs text-accent">⏳ 変更の承認待ち</div>}
                  {canChange(o) && !o.changePending && <Link href={`/customer/history/${o.id}/change`} className="flex min-h-11 items-center text-sm text-silver underline">✎ 内容の変更を申請する</Link>}
                  {o.confirmation && o.confirmation.state !== "confirmed" && <div className="text-xs text-accent">{CONFIRM_LABEL[o.confirmation.state]}</div>}
                  {docs.filter((d) => d.orderId === o.id).map((d) => <a key={d.id} href={`/api/documents/${d.id}/pdf`} target="_blank" className="flex min-h-11 items-center text-sm text-silver underline">📄 納品書 {d.no} を開く</a>)}
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
