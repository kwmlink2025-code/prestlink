import Link from "next/link";
import { repo } from "@/lib/repo";
import { Card, Section, Empty, input } from "./ui";
import { ActionForm } from "./ActionForm";
import { ConfirmSubmit } from "./ConfirmSubmit";
import { addShiftsAction, deleteShiftAction } from "@/app/schedule-actions";
import { WD, addDays, fmtMD, todayJST } from "@/lib/dates";

/**
 * シフト(施工を受け付けられる時間帯)の登録・一覧。
 * 提携先は自分の分だけ、管理者は partners を渡すと提携先を選んで登録できる。
 */
export async function ShiftManager({ partnerId, partners, basePath }: { partnerId: string; partners?: { id: string; name: string }[]; basePath: string }) {
  const today = todayJST();
  const until = addDays(today, 41);
  const [shifts, orders] = await Promise.all([repo.shifts({ partnerId, from: today, to: until }), repo.orders({ partnerId, kind: "service" })]);
  const booked = (d: string) => orders.filter((o) => o.date === d && o.startTime && o.status !== "cancelled" && o.assignment !== "declined");
  const dates = [...new Set(shifts.map((s) => s.date))];
  const noShift14 = !shifts.some((s) => s.date <= addDays(today, 13));
  return (
    <>
      {partners && (
        <nav aria-label="提携先の切り替え" className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-1">
          {partners.map((p) => <Link key={p.id} href={`${basePath}?partner=${p.id}`} aria-current={p.id === partnerId ? "page" : undefined} className={`flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm ${p.id === partnerId ? "border-silver bg-surface2 font-semibold" : "border-line text-muted"}`}>{p.id === partnerId && "✔ "}{p.name}</Link>)}
        </nav>
      )}
      {noShift14 && <p role="alert" className="mb-4 rounded-lg border border-accent p-3 text-sm">⚠ 2週間以内のシフトがありません。シフトがないと、取引先は施工の予約ができません。</p>}
      <Section title="シフトを登録する" desc="期間と曜日を選ぶと、まとめて登録できます（1日だけなら開始日と終了日を同じ日に）">
        <Card>
          <ActionForm action={addShiftsAction} className="grid grid-cols-1 gap-3">
            <input type="hidden" name="partnerId" value={partnerId} />
            <div className="grid grid-cols-2 gap-2">
              <label className="grid grid-cols-1 gap-1 text-sm">開始日<input name="from" type="date" min={today} defaultValue={addDays(today, 1)} required className={input} /></label>
              <label className="grid grid-cols-1 gap-1 text-sm">終了日<input name="to" type="date" min={today} defaultValue={addDays(today, 14)} required className={input} /></label>
              <label className="grid grid-cols-1 gap-1 text-sm">受付開始<input name="start" type="time" step={1800} defaultValue="09:00" required className={input} /></label>
              <label className="grid grid-cols-1 gap-1 text-sm">受付終了<input name="end" type="time" step={1800} defaultValue="18:00" required className={input} /></label>
            </div>
            <fieldset>
              <legend className="mb-1 text-sm">曜日（選ばない場合は毎日）</legend>
              <div className="grid grid-cols-7 gap-1">
                {[1, 2, 3, 4, 5, 6, 0].map((w) => (
                  <label key={w} className="flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-lg border border-line text-sm has-[:checked]:border-silver has-[:checked]:bg-surface2 has-[:checked]:font-bold">
                    <input type="checkbox" name="dow" value={w} defaultChecked={w >= 1 && w <= 5} className="h-4 w-4" />{WD[w]}
                  </label>
                ))}
              </div>
            </fieldset>
            <ConfirmSubmit full confirm={{ title: "シフトを登録しますか？", points: ["選んだ期間・曜日にシフトを登録します", "登録した時間は、取引先が施工を予約できる枠になります"], note: "すでにシフトがある日と重なる場合は、登録されません", ok: "登録する" }}>シフトを登録する</ConfirmSubmit>
          </ActionForm>
        </Card>
      </Section>
      <Section title="登録済みのシフト（6週間先まで）">
        {dates.length === 0 && <Empty>登録済みのシフトはありません</Empty>}
        {dates.map((d) => (
          <Card key={d} className="grid grid-cols-1 gap-2 text-sm">
            <div className="flex items-center justify-between"><b>{fmtMD(d)}</b><span className="text-xs text-muted">{booked(d).length > 0 ? `施工 ${booked(d).length}件` : "施工の予定なし"}</span></div>
            {shifts.filter((s) => s.date === d).map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface2 p-2">
                <span>🕘 {s.start}〜{s.end}</span>
                <ActionForm action={deleteShiftAction}><input type="hidden" name="id" value={s.id} />
                  <ConfirmSubmit tone="ghost" className="!min-h-10 text-sm" confirm={{ title: `${fmtMD(d)} ${s.start}〜${s.end} のシフトを削除しますか？`, points: ["この時間は、新しい予約を受け付けなくなります", "すでに入っている施工の予定は変わりません"], ok: "削除する" }}>削除</ConfirmSubmit>
                </ActionForm>
              </div>
            ))}
            {booked(d).map((o) => <div key={o.id} className="text-xs text-muted">🔧 {o.startTime}〜{o.endTime} {o.vehicle}（{o.assignment === "approved" ? "確定" : "回答待ち"}）</div>)}
          </Card>
        ))}
      </Section>
    </>
  );
}
