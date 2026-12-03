import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { Card, Section, PageHeader, LinkCard } from "@/components/ui";
import { yen } from "@/lib/money";
import { ADMIN_MENU } from "../menu";

export default async function More() {
  await connection();
  const [items, customers, rules, stock] = await Promise.all([repo.items(), repo.customers(), repo.priceRules(), repo.stock()]);
  const low = stock.filter((s) => s.available < (s.item.minStock ?? 0)).length;
  return (
    <>
      <PageHeader title="メニュー" desc="すべての画面と設定です。押すとその画面に移動します。" />
      {ADMIN_MENU.map((g) => ({ ...g, items: g.items.filter((n) => n.href !== "/admin/more") })).filter((g) => g.items.length > 0).map((g) => (
        <Section key={g.title} title={g.title}>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {g.items.map((n) => <LinkCard key={n.href} href={n.href} icon={n.icon} title={n.label} desc={n.desc} badge={n.href === "/admin/inventory" && low > 0 ? `不足 ${low}` : undefined} alert={n.href === "/admin/inventory" && low > 0} />)}
          </div>
        </Section>
      ))}
      <Section title="他の利用者の画面を確認（管理者のみ）" desc="取引先・提携先から見える画面を、そのまま確認できます">
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          <LinkCard href="/customer" icon="🏢" title="取引先の画面" desc="施工依頼・商品注文・履歴" />
          <LinkCard href="/partner" icon="🔧" title="提携先の画面" desc="作業依頼・予定・施工報告" />
        </div>
      </Section>
      <Section title="取引先別の適用価格" desc="注文時に自動で使われる価格ルールです（確定済みの注文には影響しません）">
        {customers.map((c) => (
          <Card key={c.id}>
            <div className="font-semibold">{c.name}（{c.code}）</div>
            <div className="text-xs text-muted">締め日 {c.closingDay === 31 ? "月末" : `${c.closingDay}日`} ・ 店舗 {c.branches.join("・")} ・ 納品書の金額表示 {c.showAmountsOnNote ? "あり" : "なし"}</div>
            {rules.filter((r) => r.scopeId === c.id || c.branches.includes(r.scopeId ?? "")).map((r) => { const it = items.find((i) => i.id === r.targetId)!; return <div key={r.id} className="mt-1 text-sm">{it.name}：定価{yen(it.listPrice)} → {r.method === "ratio_of_list" ? `定価の${r.value}%` : r.method === "discount_rate" ? `${r.value}%引き` : `固定 ${yen(r.value)}`}（{r.scope === "branch" ? `${r.scopeId}のみ` : "全店舗"}）</div>; })}
          </Card>
        ))}
      </Section>
    </>
  );
}
