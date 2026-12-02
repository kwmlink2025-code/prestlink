import { connection } from "next/server";
import Link from "next/link";
import { repo } from "@/lib/repo";
import { Card, Section } from "@/components/ui";
import { yen } from "@/lib/money";

export default async function More() {
  await connection(); // 実行時データ(デモのインメモリDB/現在日付)
  const [items, customers, rules, stock] = await Promise.all([repo.items(), repo.customers(), repo.priceRules(), repo.stock()]);
  return (
    <>
      <Section title="他の画面を確認（管理者のみ）">
        <Card className="grid gap-2 text-sm"><a className="underline" href="/customer">取引先の画面 → /customer</a><a className="underline" href="/partner">提携業者の画面 → /partner</a></Card>
      </Section>
      <Section title="経理">
        <Link href="/admin/payouts"><Card className="flex justify-between"><span>委託費の精算・支払明細書</span><span>›</span></Card></Link>
        <Link href="/admin/billing"><Card className="flex justify-between"><span>請求書・入金・売掛金</span><span>›</span></Card></Link>
      </Section>
      <Section title="在庫・仕入">
        <Link href="/admin/purchasing"><Card className="flex justify-between"><span>仕入・発注（発注候補）</span><span>›</span></Card></Link>
        <Link href="/admin/products"><Card className="flex justify-between"><span>商品マスター（手入力・CSV取込）</span><span>›</span></Card></Link>
        <Link href="/admin/inventory"><Card className="flex justify-between"><span>在庫・入庫・棚卸を開く</span><span>{stock.filter((s) => s.available < (s.item.minStock ?? 0)).length > 0 ? "⚠ 不足あり" : "›"}</span></Card></Link>
      </Section>
      <Section title="受注先別 適用価格（リアルタイム計算の元データ）">
        {customers.map((c) => <Card key={c.id}><div className="font-semibold">{c.name}（{c.code}）</div><div className="text-xs text-muted">締め日 {c.closingDay === 31 ? "月末" : c.closingDay + "日"} ・ 店舗 {c.branches.join("・")}</div>
          {rules.filter((r) => r.scopeId === c.id || c.branches.includes(r.scopeId ?? "")).map((r) => { const it = items.find((i) => i.id === r.targetId)!; return <div key={r.id} className="mt-1 text-sm">{it.name}：定価{yen(it.listPrice)} → {r.method === "ratio_of_list" ? `掛率${r.value}%` : r.method === "discount_rate" ? `値引率${r.value}%` : `固定${yen(r.value)}`}（{r.scope === "branch" ? "店舗別" : "法人別"}）</div>; })}
        </Card>)}
      </Section>
    </>
  );
}
