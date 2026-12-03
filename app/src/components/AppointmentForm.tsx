import { Card, input } from "./ui";
import { ActionForm } from "./ActionForm";
import { ConfirmSubmit } from "./ConfirmSubmit";
import { saveAppointmentAction } from "@/app/schedule-actions";
import { APPOINTMENT_KIND, type Appointment } from "@/lib/domain";

/** 商談・打合せ・外出などの予定の登録/変更フォーム。管理者は担当者(自分/提携先)を選べる。 */
export function AppointmentForm({ appt, partners, customers, defaultDate }: { appt?: Appointment; partners?: { id: string; name: string }[]; customers?: { id: string; name: string }[]; defaultDate: string }) {
  const f = (label: string, el: React.ReactNode) => <label className="grid grid-cols-1 gap-1 text-sm">{label}{el}</label>;
  const allDay = appt ? !appt.start : false;
  return (
    <Card>
      <ActionForm action={saveAppointmentAction} className="grid grid-cols-1 gap-3">
        {appt && <input type="hidden" name="id" value={appt.id} />}
        {partners && f("担当者", <select name="owner" defaultValue={appt ? `${appt.ownerType}:${appt.ownerId}` : "admin:admin"} className={input}><option value="admin:admin">自分（管理者）</option>{partners.map((p) => <option key={p.id} value={`partner:${p.id}`}>{p.name}</option>)}</select>)}
        <div className="grid grid-cols-2 gap-2">
          {f("種類", <select name="kind" defaultValue={appt?.kind ?? "meeting"} className={input}>{Object.entries(APPOINTMENT_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>)}
          {f("日付", <input name="date" type="date" required defaultValue={appt?.date ?? defaultDate} className={input} />)}
        </div>
        {f("件名（必須）", <input name="title" required maxLength={80} defaultValue={appt?.title} placeholder="例：〇〇自動車 新規商談" className={input} />)}
        <div className="grid grid-cols-2 gap-2">
          {f("開始", <input name="start" type="time" step={900} defaultValue={appt?.start} className={input} />)}
          {f("終了", <input name="end" type="time" step={900} defaultValue={appt?.end} className={input} />)}
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="allDay" defaultChecked={allDay} className="h-5 w-5" />終日（時間を決めない）</label>
        {f("場所", <input name="place" defaultValue={appt?.place} className={input} />)}
        {customers && f("関係する取引先（任意）", <select name="customerId" defaultValue={appt?.customerId ?? ""} className={input}><option value="">なし</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>)}
        {f("メモ", <textarea name="note" rows={3} defaultValue={appt?.note} className={input} />)}
        {appt && f("状態", <select name="status" defaultValue={appt.status} className={input}><option value="planned">予定</option><option value="done">完了</option><option value="cancelled">取消</option></select>)}
        <p className="text-xs text-muted">提携先の予定にすると、その時間は施工の予約枠から外れます（「私用」も同じ）。</p>
        <ConfirmSubmit full confirm={{ title: appt ? "予定を変更しますか？" : "予定を登録しますか？", points: ["入力した内容でカレンダーに登録します", "提携先の予定の場合、その時間は施工の予約を受け付けません"], ok: appt ? "変更する" : "登録する" }}>{appt ? "予定を変更する" : "予定を登録する"}</ConfirmSubmit>
      </ActionForm>
    </Card>
  );
}
