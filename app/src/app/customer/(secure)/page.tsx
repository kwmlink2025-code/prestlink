import Link from "next/link";
import { connection } from "next/server";
import { requireSession } from "@/lib/auth";
import { repo } from "@/lib/repo";
import { Section, StatTile, LinkCard, Empty } from "@/components/ui";
import { yen } from "@/lib/money";
import { balanceOf } from "@/lib/billing";
import { STATUS_LABEL } from "@/lib/domain";
import { fmtMD, relDay, todayJST } from "@/lib/dates";

export default async function CHome() {
  await connection();
  const today = todayJST();
  const cid = (await requireSession()).customerId;
  const [orders, invoices, items] = await Promise.all([repo.orders({ customerId: cid }), repo.invoices({ customerId: cid }), repo.items()]);
  const toApprove = (await repo.pendingChanges({ customerId: cid })).filter((c) => c.requestedBy.role === "admin");
  const live = orders.filter((o) => !["delivered", "cancelled"].includes(o.status));
  const svc = live.filter((o) => o.kind === "service");
  const prod = live.filter((o) => o.kind === "product");
  const unpaid = invoices.filter((i) => i.status === "issued" && balanceOf(i) > 0);
  const upcoming = live.filter((o) => o.date && o.date >= today).sort((a, b) => `${a.date}${a.startTime ?? ""}`.localeCompare(`${b.date}${b.startTime ?? ""}`)).slice(0, 5);
  const name = (id: string) => items.find((i) => i.id === id)?.name ?? "";
  const toConfirm = orders.filter((o) => o.confirmation?.state === "pending");
  return (
    <>
      {toApprove.length > 0 && <Link href="/customer/history" className="mb-4 flex min-h-12 items-center justify-between rounded-lg border border-accent p-3 text-sm text-accent"><span>⏳ 内容の変更について、承認をお願いします（{toApprove.length}件）</span><span aria-hidden>›</span></Link>}
      {toConfirm.length > 0 && <Link href="/customer/history" className="mb-4 flex min-h-12 items-center justify-between rounded-lg border border-accent p-3 text-sm text-accent"><span>⏳ 内容のご確認をお願いします（{toConfirm.length}件）</span><span aria-hidden>›</span></Link>}
      <div className="mb-6 grid grid-cols-1 gap-3 md:grid-cols-2">
        <LinkCard href="/customer/request" icon="🔧" title="施工を依頼する" desc="車両・メニュー・希望日" />
        <LinkCard href="/customer/products" icon="🛒" title="商品を注文する" desc="御社専用の価格で注文" />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatTile href="/customer/history?tab=service" icon="🔧" label="進行中の施工" value={`${svc.length}件`} sub="押すと一覧を表示" />
        <StatTile href="/customer/history?tab=product" icon="🛒" label="納品待ちの注文" value={`${prod.length}件`} sub="押すと一覧を表示" />
        <StatTile href="/customer/history?view=calendar" icon="▦" label="今後の予定" value={`${upcoming.length}件`} sub="カレンダーで見る" />
        <StatTile href="/customer/history?tab=invoice" icon="¥" label="お支払い待ちの請求" value={yen(unpaid.reduce((a, i) => a + balanceOf(i), 0))} sub={`${unpaid.length}件`} alert={unpaid.some((i) => i.dueDate < today)} />
      </div>
      <Section title="今後の予定" more={{ href: "/customer/history?view=calendar", label: "カレンダーで見る" }}>
        {upcoming.length === 0 && <Empty>予定はありません</Empty>}
        {upcoming.map((o) => (
          <LinkCard key={o.id} href={`/customer/history#o-${o.id}`} icon={o.kind === "service" ? "🔧" : "🛒"}
            title={`${relDay(o.date!, today)} ${fmtMD(o.date!)} ${o.startTime ?? ""} ${o.kind === "service" ? `施工：${o.vehicle}` : "商品のお届け"}`}
            desc={`${o.branchName} ・ ${o.lines.map((l) => name(l.itemId)).join("、")}`} badge={STATUS_LABEL[o.status]} />
        ))}
      </Section>
      {unpaid.length > 0 && (
        <Section title="お支払い待ちの請求書">
          {unpaid.map((i) => <LinkCard key={i.id} external href={`/api/invoices/${i.id}/pdf`} icon="📄" title={`${i.no}　${yen(balanceOf(i))}`} desc={`お支払い期限 ${i.dueDate}${i.dueDate < today ? "（期限を過ぎています）" : ""} ・ 押すとPDFが開きます`} alert={i.dueDate < today} badge={i.dueDate < today ? "期限超過" : undefined} />)}
        </Section>
      )}
    </>
  );
}
