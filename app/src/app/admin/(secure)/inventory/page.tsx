import { connection } from "next/server";
import Link from "next/link";
import { repo } from "@/lib/repo";
import { Card, Section, PageHeader, FilterTabs, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { receiveStock, stocktake } from "@/app/actions";

const TYPE: Record<string, string> = { purchase_in: "入庫", sale_out: "販売出庫", work_use: "施工で使用", transfer: "移動", return: "返品", dispose: "廃棄", damage: "破損", stocktake_adj: "棚卸調整" };

export default async function Inventory(props: PageProps<"/admin/inventory">) {
  await connection();
  const sp = await props.searchParams;
  const tab = sp.tab === "in" || sp.tab === "count" || sp.tab === "log" ? sp.tab : "list";
  const [stock, moves] = await Promise.all([repo.stock(), repo.movements()]);
  const name = (id: string) => stock.find((s) => s.item.id === id)?.item.name ?? id;
  const low = stock.filter((s) => s.available < (s.item.minStock ?? 0));
  return (
    <>
      <PageHeader title="在庫・棚卸" desc="在庫数は入出庫の記録から自動で計算しています。">
        {low.length > 0 && <Link href="/admin/purchasing" className="flex min-h-11 items-center rounded-lg border border-accent px-3 text-sm text-accent">⚠ 不足 {low.length}品目 → 発注へ</Link>}
      </PageHeader>
      <FilterTabs label="表示の切り替え" items={[["list", "在庫一覧"], ["in", "入庫を記録"], ["count", "棚卸"], ["log", "入出庫の履歴"]].map(([k, l]) => ({ href: `?tab=${k}`, label: l, active: tab === k }))} />

      {tab === "list" && (
        <Section title="在庫一覧" desc="現在庫＝手元にある数 ／ 引当＝注文で確保済み ／ 販売可能＝現在庫−引当">
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {stock.map((s) => {
              const isLow = s.available < (s.item.minStock ?? 0);
              return (
                <Card key={s.item.id} className={isLow ? "border-accent" : ""}>
                  <div className="flex items-start justify-between gap-2"><div className="font-semibold">{s.item.name}</div>{isLow && <span className="shrink-0 rounded bg-accent px-1.5 text-[10px] font-bold text-white">⚠ 不足</span>}</div>
                  <div className="mt-1 grid grid-cols-3 text-center text-sm">
                    <div><div className="text-xs text-muted">現在庫</div><b>{s.onHand}</b></div>
                    <div><div className="text-xs text-muted">引当</div><b>{s.reserved}</b></div>
                    <div><div className="text-xs text-muted">販売可能</div><b className={isLow ? "text-accent" : ""}>{s.available}</b></div>
                  </div>
                  <div className="mt-1 text-xs text-muted">最低在庫 {s.item.minStock ?? "—"} ／ 単位 {s.item.unit}</div>
                </Card>
              );
            })}
          </div>
        </Section>
      )}

      {tab === "in" && (
        <Section title="入庫を記録" desc="発注書を使わずに入ってきた商品を記録します（発注書がある場合は「仕入・発注」で入荷を記録）">
          <Card><ActionForm action={receiveStock} className="grid grid-cols-1 gap-3">
            <label className="grid grid-cols-1 gap-1 text-sm">商品<select name="itemId" className={input}>{stock.map((s) => <option key={s.item.id} value={s.item.id}>{s.item.name}（現在庫 {s.onHand}）</option>)}</select></label>
            <label className="grid grid-cols-1 gap-1 text-sm">入庫する数量<input name="qty" type="number" inputMode="numeric" min={1} required className={input} /></label>
            <label className="grid grid-cols-1 gap-1 text-sm">備考（仕入先・伝票番号など）<input name="reason" className={input} /></label>
            <ConfirmSubmit full confirm={{ title: "入庫を記録しますか？", points: ["入力した数量を在庫に追加します"], note: "間違えた場合は棚卸で正しい数に調整できます", ok: "入庫を記録する" }}>✔ 入庫を記録する</ConfirmSubmit>
          </ActionForm></Card>
        </Section>
      )}

      {tab === "count" && (
        <Section title="棚卸（実際の数に合わせる）" desc="数えた実際の数を入力すると、帳簿との差を調整として記録します">
          <Card><ActionForm action={stocktake} className="grid grid-cols-1 gap-3">
            <label className="grid grid-cols-1 gap-1 text-sm">商品<select name="itemId" className={input}>{stock.map((s) => <option key={s.item.id} value={s.item.id}>{s.item.name}（帳簿上 {s.onHand}）</option>)}</select></label>
            <label className="grid grid-cols-1 gap-1 text-sm">実際に数えた数<input name="actual" type="number" inputMode="numeric" min={0} required className={input} /></label>
            <label className="grid grid-cols-1 gap-1 text-sm">差が出た理由（必須）<input name="reason" required className={input} placeholder="例：破損品を廃棄済み" /></label>
            <ConfirmSubmit full confirm={{ title: "棚卸の結果を記録しますか？", points: ["帳簿上の在庫数を、入力した実際の数に合わせます", "差の分を「棚卸調整」として履歴に残します"], ok: "棚卸を記録する" }}>✔ 棚卸の結果を記録する</ConfirmSubmit>
          </ActionForm></Card>
        </Section>
      )}

      {tab === "log" && (
        <Section title="入出庫の履歴（新しい順・30件）">
          {moves.slice(0, 30).map((m) => (
            <Card key={m.id} className="flex justify-between gap-2 text-sm"><div className="min-w-0"><div className="truncate">{name(m.itemId)}</div><div className="text-xs text-muted">{TYPE[m.type]} ・ {m.reason} ・ {m.at.slice(0, 10)}</div></div><b className={m.qty < 0 ? "text-accent" : ""}>{m.qty > 0 ? "＋" : "−"}{Math.abs(m.qty)}</b></Card>
          ))}
        </Section>
      )}
    </>
  );
}
