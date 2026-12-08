import { connection } from "next/server";
import Link from "next/link";
import { repo } from "@/lib/repo";
import { Card, StatusBadge, PageHeader, FilterTabs, Empty, input } from "@/components/ui";
import { yen } from "@/lib/money";
import { totals } from "@/lib/order";
import { fmtMD } from "@/lib/dates";
import type { Order } from "@/lib/domain";
import { CHANNEL_LABEL, CONFIRM_LABEL } from "@/lib/request";

const FILTERS: [string, string, (o: Order) => boolean][] = [
  ["todo", "要対応", (o) => o.status === "new" || o.assignment === "pending" || o.status === "awaiting_receipt"],
  ["unassigned", "日程・担当未定", (o) => o.kind === "service" && !["delivered", "cancelled"].includes(o.status) && (!o.partnerId || !o.date || !o.startTime)],
  ["active", "進行中", (o) => !["delivered", "cancelled"].includes(o.status)],
  ["done", "納品完了", (o) => o.status === "delivered"],
  ["cancelled", "キャンセル", (o) => o.status === "cancelled"],
  ["all", "すべて", () => true],
];
const NEXT: Partial<Record<Order["status"], string>> = {
  new: "内容を確認", scheduling: "日程・担当を決める", pending_approval: "提携先の回答待ち", confirmed: "施工日を待つ", in_progress: "施工中",
  awaiting_receipt: "受領サイン待ち", delivered: "請求へ",
};

export default async function Orders(props: PageProps<"/admin/orders">) {
  await connection();
  const sp = await props.searchParams;
  const f = FILTERS.some(([k]) => k === sp.f) ? String(sp.f) : "active";
  const kind = sp.kind === "service" || sp.kind === "product" ? sp.kind : "";
  const q = String(sp.q ?? "").trim();
  const [orders, customers, items] = await Promise.all([repo.orders(), repo.customers(), repo.items()]);
  const cName = (id: string) => customers.find((c) => c.id === id)?.name ?? "";
  const pred = FILTERS.find(([k]) => k === f)![2];
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams(Object.entries({ f, kind, q, ...o }).filter(([, v]) => v)).toString();
  const base = orders.filter((o) => (!kind || o.kind === kind) && (!q || [o.no, o.vehicle, o.plate, cName(o.customerId), o.branchName].some((s) => s?.includes(q))));
  const list = base.filter(pred).sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9"));
  return (
    <>
      <PageHeader title="受注・依頼" desc="施工依頼と商品注文。押すと詳細と次の操作が表示されます。">
        <Link href="/admin/orders/new" className="flex min-h-11 items-center rounded-lg border border-accent px-3 text-sm font-semibold">＋ 代理入力（電話・LINEなど）</Link>
        <Link href="/admin/schedule" className="flex min-h-11 items-center rounded-lg border border-line px-3 text-sm">▦ カレンダーで見る</Link>
      </PageHeader>
      <form className="mb-3 flex gap-2" role="search">
        <input type="hidden" name="f" value={f} />{kind && <input type="hidden" name="kind" value={kind} />}
        <input name="q" defaultValue={q} placeholder="番号・車種・登録番号・取引先で検索" className={input} aria-label="検索" />
        <button className="min-h-12 shrink-0 rounded-lg border border-line bg-surface2 px-4 font-semibold">検索</button>
      </form>
      <FilterTabs label="状態で絞り込み" items={FILTERS.map(([k, label, p]) => ({ href: qs({ f: k }), label, count: base.filter(p).length, active: f === k }))} />
      <FilterTabs label="種別で絞り込み" items={[["", "施工・商品"], ["service", "施工のみ"], ["product", "商品のみ"]].map(([k, label]) => ({ href: qs({ kind: k }), label, active: kind === k }))} />
      <div className="grid grid-cols-1 gap-2">
        {list.length === 0 && <Empty>該当する案件はありません</Empty>}
        {list.map((o) => (
          <Link key={o.id} href={`/admin/orders/${o.id}`}>
            <Card className={`flex items-center justify-between gap-3 hover:bg-surface2 ${FILTERS[0][2](o) ? "border-accent/60" : ""}`}>
              <div className="min-w-0">
                <div className="text-xs text-muted">{o.kind === "service" ? "🔧 施工" : "🛒 商品"} ・ {o.no} ・ {o.date ? fmtMD(o.date) : "日程未定"}{o.startTime && ` ${o.startTime}`}</div>
                <div className="truncate font-semibold">{cName(o.customerId)} {o.branchName}</div>
                <div className="truncate text-sm text-muted">{o.vehicle ? `${o.vehicle} ・ ` : ""}{o.lines.map((l) => `${items.find((i) => i.id === l.itemId)?.name} ×${l.qty}`).join("、")}</div>
                {(o.channel !== "app" || o.confirmation?.state === "pending") && <div className={`mt-0.5 text-xs ${o.confirmation?.state === "confirmed" ? "text-muted" : "text-accent"}`}>{o.channel !== "app" && `${CHANNEL_LABEL[o.channel]}`}{o.confirmation && o.confirmation.state !== "confirmed" && ` ・ ${CONFIRM_LABEL[o.confirmation.state]}`}</div>}
                {o.changePending && <div className="mt-0.5 text-xs text-accent">⏳ 変更の承認待ち</div>}
                {NEXT[o.status] && <div className="mt-0.5 text-xs text-silver">次：{NEXT[o.status]}</div>}
              </div>
              <div className="shrink-0 text-right"><div className="font-semibold">{yen(totals(o).net)}</div><div className="text-[10px] text-muted">税抜</div><StatusBadge s={o.status} /></div>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
