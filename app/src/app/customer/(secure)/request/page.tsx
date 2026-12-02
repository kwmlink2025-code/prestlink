import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { resolvePrice } from "@/lib/pricing";
import { Card, PageHeader, input } from "@/components/ui";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { todayJST } from "@/lib/dates";
import { yen } from "@/lib/money";
import { createRequest } from "@/app/actions";

export default async function Req() {
  await connection(); // 実行時データ(デモのインメモリDB/現在日付)
  const [services, rules, customers] = await Promise.all([repo.items("service"), repo.priceRules(), repo.customers()]);
  const sessionCustomerId = (await requireSession()).customerId;
  const c = customers.find((x) => x.id === sessionCustomerId)!;
  const today = todayJST();
  return (
    <form action={createRequest} className="grid grid-cols-1 gap-4 pb-28 md:pb-0">
      <PageHeader title="施工を依頼する" desc="内容を入力して送信してください。日時は担当者が調整し、確定したらこのアプリでお知らせします。" />
      <label className="grid grid-cols-1 gap-1 text-sm">店舗<select name="branch" className={input}>{c.branches.map((b) => <option key={b}>{b}</option>)}</select></label>
      <label className="grid grid-cols-1 gap-1 text-sm">施工メニュー（御社価格・税抜）
        <select name="itemId" required className={input}>{services.map((s) => { const p = resolvePrice(s, rules, { customerId: c.id, branchId: c.branches[0], date: today }); return <option key={s.id} value={s.id}>{s.name} — {yen(p.unitPrice)}</option>; })}</select></label>
      <label className="grid grid-cols-1 gap-1 text-sm">車種<input name="vehicle" required className={input} placeholder="例：プリウス" /></label>
      <label className="grid grid-cols-1 gap-1 text-sm">登録番号<input name="plate" className={input} placeholder="例：横浜 300 あ 12-34" /></label>
      <label className="grid grid-cols-1 gap-1 text-sm">希望施工日<input name="date" type="date" required min={today} className={input} /></label>
      <label className="grid grid-cols-1 gap-1 text-sm">特記事項<textarea name="note" rows={3} className={input} /></label>
      <Card className="text-xs text-muted">ℹ 送信した時点では予約は確定しません。担当者が内容を確認し、日時と施工担当が決まると「履歴・予定」で「施工確定」と表示されます。</Card>
      <div className="safe-b fixed inset-x-0 bottom-14 z-10 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0"><ConfirmSubmit full pendingText="送信中…" confirm={{ title: "この内容で施工を依頼しますか？", points: ["施工依頼を送信します（この時点では予約は確定しません）", "金額は御社の契約価格で計算されます", "日時が決まると「履歴・予定」に表示されます"], note: "送信後に内容を変えたい場合は、担当者にご連絡ください", ok: "依頼を送信する" }}>施工依頼を送信する</ConfirmSubmit></div>
    </form>
  );
}
