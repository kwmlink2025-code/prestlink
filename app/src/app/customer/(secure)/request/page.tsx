import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import { randomUUID } from "node:crypto";
import { repo } from "@/lib/repo";
import { resolvePrice } from "@/lib/pricing";
import { Card, PageHeader, input } from "@/components/ui";
import { AdBanner } from "@/components/AdBanner";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { BookingPicker } from "@/components/BookingPicker";
import { submitServiceRequest } from "@/app/schedule-actions";
import { availability, busyOf, workMinutesOf } from "@/lib/booking";
import { addDays, nowMinJST, todayJST } from "@/lib/dates";
import { yen } from "@/lib/money";

export default async function Req() {
  await connection();
  const today = todayJST();
  const [services, rules, customers, settings, orders, appointments] = await Promise.all([repo.items("service"), repo.priceRules(), repo.customers(), repo.bookingSettings(), repo.orders({ kind: "service" }), repo.appointments({ ownerType: "partner", from: today })]);
  const first = addDays(today, settings.leadDays), last = addDays(today, settings.horizonDays);
  const shifts = await repo.shifts({ from: first, to: last });
  const cid = (await requireSession()).customerId;
  const c = customers.find((x) => x.id === cid)!;
  const busy = busyOf(orders, appointments);
  // 取引先には提携先名を見せず、空いている開始時刻だけを渡す
  const avail = Object.fromEntries(services.map((s) => [s.id, Object.fromEntries(Object.entries(availability({ today, nowMin: nowMinJST(), durationMin: workMinutesOf(s, settings), shifts, busy, settings })).map(([d, sl]) => [d, sl.map((x) => x.start)]))]));
  const menus = services.map((s) => ({ id: s.id, name: s.name, minutes: workMinutesOf(s, settings), price: yen(resolvePrice(s, rules, { customerId: c.id, branchId: c.branches[0], date: today }).unitPrice) }));
  return (
    <>
    <AdBanner placement="customer_request" />
    <ActionForm action={submitServiceRequest} className="grid grid-cols-1 gap-4 pb-28 md:pb-0">
      <PageHeader title="施工を依頼する" desc="空いている日時を選んで予約できます。担当の施工スタッフが承認すると予約が確定します。" />
      <input type="hidden" name="requestKey" value={randomUUID()} />
      <BookingPicker menus={menus} avail={avail} today={today} firstDate={first} lastDate={last} />
      <Card className="grid grid-cols-1 gap-3">
        <div className="text-sm font-semibold">車両と施工場所</div>
        <label className="grid grid-cols-1 gap-1 text-sm">施工する店舗<select name="branch" className={input}>{c.branches.map((b) => <option key={b}>{b}</option>)}</select></label>
        <label className="grid grid-cols-1 gap-1 text-sm">車種（必須）<input name="vehicle" required className={input} placeholder="例：プリウス" /></label>
        <label className="grid grid-cols-1 gap-1 text-sm">登録番号<input name="plate" className={input} placeholder="例：横浜 300 あ 12-34" /></label>
        <label className="grid grid-cols-1 gap-1 text-sm">特記事項<textarea name="note" rows={3} className={input} placeholder="例：納車前のため○日までに完了希望" /></label>
      </Card>
      <Card className="text-xs text-muted">ℹ 予約を送ると、その時間を仮押さえして施工スタッフに依頼します。スタッフが承認すると「施工確定」になり、「履歴・予定」に表示されます。万一担当できない場合は、別のスタッフか担当者から日程をご相談します。</Card>
      <div className="safe-b fixed inset-x-0 bottom-14 z-10 border-t border-line bg-bg p-3 md:static md:border-0 md:p-0">
        <ConfirmSubmit full pendingText="送信中…" confirm={{ title: "この内容で施工を依頼しますか？", points: ["選んだ日時を仮押さえして、施工スタッフに依頼します（日時を相談する場合は希望日として送ります）", "金額は御社の契約価格で計算されます", "スタッフの承認で予約が確定します"], note: "送信後に内容を変えたい場合は、担当者にご連絡ください", ok: "依頼を送信する" }}>施工依頼を送信する</ConfirmSubmit>
      </div>
    </ActionForm>
    </>
  );
}
