import { requireSession } from "@/lib/auth";
import { connection } from "next/server";
import { randomUUID } from "node:crypto";
import { repo } from "@/lib/repo";
import { resolvePrice } from "@/lib/pricing";
import { Card, PageHeader, input } from "@/components/ui";
import { AdBanner } from "@/components/AdBanner";
import { RequestFlow } from "@/components/RequestFlow";
import { ImageAttachments } from "@/components/ImageAttachments";
import { BookingPicker } from "@/components/BookingPicker";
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
  // 前回入力した依頼担当者名を初期値にする(二度入力させない)
  const lastRequester = orders.find((o) => o.customerId === c.id && o.request?.requesterName)?.request?.requesterName ?? "";
  return (
    <>
      <AdBanner placement="customer_request" />
      <PageHeader title="施工を依頼する" desc="空いている日時を選んで予約できます。担当の施工スタッフが承認すると予約が確定します。送信の前に、確認画面で内容をご確認いただけます。" />
      <RequestFlow>
        <input type="hidden" name="requestKey" value={randomUUID()} />
        <BookingPicker menus={menus} avail={avail} today={today} firstDate={first} lastDate={last} />
        <Card className="grid grid-cols-1 gap-3">
          <div className="text-sm font-semibold">依頼される方</div>
          <label className="grid grid-cols-1 gap-1 text-sm">依頼担当者名（必須）<input name="requesterName" required maxLength={40} defaultValue={lastRequester} autoComplete="name" className={input} placeholder="例：青木 太郎" /><span className="text-xs text-muted">この依頼を出す方のお名前です。納品書・請求書の確認のために記録します。</span></label>
        </Card>
        <Card className="grid grid-cols-1 gap-3">
          <div className="text-sm font-semibold">車両と施工場所</div>
          <label className="grid grid-cols-1 gap-1 text-sm">施工する店舗<select name="branch" className={input}>{c.branches.map((b) => <option key={b}>{b}</option>)}</select></label>
          <label className="grid grid-cols-1 gap-1 text-sm">施工場所の補足（任意）<input name="placeNote" maxLength={100} className={input} placeholder="例：店舗裏の駐車場、屋内ピット" /><span className="text-xs text-muted">施工場所は、選んだ店舗になります。違う場所の場合はここに書いてください。</span></label>
          <label className="grid grid-cols-1 gap-1 text-sm">車種（必須）<input name="vehicle" required maxLength={40} className={input} placeholder="例：プリウス" /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">登録番号<input name="plate" maxLength={30} className={input} placeholder="例：横浜 300 あ 12-34" /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">車台番号（任意）<input name="vin" maxLength={30} autoCapitalize="characters" className={input} placeholder="例：ZVW50-1234567" /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">希望納期（任意）<input name="desiredDeadline" type="date" min={today} className={input} /><span className="text-xs text-muted">いつまでに終えたいか。施工日とは別の希望です。</span></label>
          <label className="grid grid-cols-1 gap-1 text-sm">特記事項<textarea name="note" rows={3} maxLength={500} className={input} placeholder="例：納車前のため○日までに完了希望" /></label>
          <ImageAttachments />
        </Card>
        <Card className="text-xs text-muted">ℹ 予約を送ると、その時間を仮押さえして施工スタッフに依頼します。スタッフが承認すると「施工確定」になり、「履歴・予定」に表示されます。万一担当できない場合は、別のスタッフか担当者から日程をご相談します。</Card>
      </RequestFlow>
    </>
  );
}
