import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { Card, Section, btnPrimary, btnGhost, input } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { ActionForm } from "@/components/ActionForm";
import { receiveStock, stocktake } from "@/app/actions";

const TYPE: Record<string, string> = { purchase_in: "入庫", sale_out: "販売出庫", work_use: "施工使用", transfer: "移動", return: "返品", dispose: "廃棄", damage: "破損", stocktake_adj: "棚卸調整" };

export default async function Inventory() {
  await connection();
  const [stock, moves] = await Promise.all([repo.stock(), repo.movements()]);
  const name = (id: string) => stock.find((s) => s.item.id === id)?.item.name ?? id;
  return (
    <>
      <Section title="在庫（台帳から算出）">
        {stock.map((s) => {
          const low = s.available < (s.item.minStock ?? 0);
          return (
            <Card key={s.item.id} className={low ? "border-accent/60" : ""}>
              <div className="font-semibold">{low && "⚠ "}{s.item.name}</div>
              <div className="mt-1 grid grid-cols-3 text-center text-sm">
                <div><div className="text-xs text-muted">現在庫</div><b>{s.onHand}</b></div>
                <div><div className="text-xs text-muted">引当</div><b>{s.reserved}</b></div>
                <div><div className="text-xs text-muted">販売可能</div><b className={low ? "text-accent" : ""}>{s.available}</b></div>
              </div>
              <div className="mt-1 text-xs text-muted">最低在庫 {s.item.minStock}{low && " ・ 発注候補"}</div>
            </Card>
          );
        })}
      </Section>
      <Section title="入庫（仕入）">
        <Card><ActionForm action={receiveStock} className="grid gap-2">
          <select name="itemId" className={input}>{stock.map((s) => <option key={s.item.id} value={s.item.id}>{s.item.name}</option>)}</select>
          <input name="qty" type="number" inputMode="numeric" min={1} required placeholder="数量" className={input} />
          <input name="reason" placeholder="備考（仕入先・伝票番号など）" className={input} />
          <SubmitButton className={btnPrimary}>入庫を記録</SubmitButton>
        </ActionForm></Card>
      </Section>
      <Section title="棚卸（差異は理由必須）">
        <Card><ActionForm action={stocktake} className="grid gap-2">
          <select name="itemId" className={input}>{stock.map((s) => <option key={s.item.id} value={s.item.id}>{s.item.name}（帳簿 {s.onHand}）</option>)}</select>
          <input name="actual" type="number" inputMode="numeric" min={0} required placeholder="実在庫" className={input} />
          <input name="reason" required placeholder="差異の理由" className={input} />
          <SubmitButton className={btnGhost}>調整を記録</SubmitButton>
        </ActionForm></Card>
      </Section>
      <Section title="入出庫履歴">
        {moves.slice(0, 30).map((m) => (
          <Card key={m.id} className="flex justify-between text-sm"><div><div>{name(m.itemId)}</div><div className="text-xs text-muted">{TYPE[m.type]} ・ {m.reason} ・ {m.at.slice(0, 10)}</div></div><b className={m.qty < 0 ? "text-accent" : ""}>{m.qty > 0 ? "+" : ""}{m.qty}</b></Card>
        ))}
      </Section>
    </>
  );
}
