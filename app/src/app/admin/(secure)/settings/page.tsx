import { connection } from "next/server";
import Link from "next/link";
import { repo } from "@/lib/repo";
import { Card, Section, PageHeader, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { saveBookingSettingsAction } from "@/app/schedule-actions";

export default async function BookingSettingsPage() {
  await connection();
  const [s, services] = await Promise.all([repo.bookingSettings(), repo.items("service")]);
  const f = (name: string, label: string, hint: string, v: number, opts?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label className="grid grid-cols-1 gap-1 text-sm">{label}<input name={name} type="number" inputMode="numeric" defaultValue={v} required className={input} {...opts} /><span className="text-xs text-muted">{hint}</span></label>
  );
  return (
    <>
      <PageHeader title="予約の設定" desc="取引先が施工を予約するときのルールです。変更は、これから受け付ける予約に適用されます。" />
      <Section title="受付のルール">
        <Card>
          <ActionForm action={saveBookingSettingsAction} className="grid grid-cols-1 gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="grid grid-cols-1 gap-1 text-sm">開始時刻の刻み<select name="slotMinutes" defaultValue={s.slotMinutes} className={input}><option value={15}>15分</option><option value={30}>30分</option><option value={60}>60分</option></select><span className="text-xs text-muted">例: 30分なら 9:00, 9:30, 10:00…から選べます</span></label>
              {f("travelMinutes", "前後に空ける時間（分）", "移動・準備のため、前後の作業との間に空ける時間", s.travelMinutes, { min: 0, max: 240 })}
              {f("leadDays", "何日後から受け付けるか", "0=当日可 ／ 1=翌日以降", s.leadDays, { min: 0, max: 30 })}
              {f("horizonDays", "何日先まで受け付けるか", "最大180日", s.horizonDays, { min: 0, max: 180 })}
              {f("defaultWorkMinutes", "標準の作業時間（分）", "施工メニューに作業時間がないときに使います", s.defaultWorkMinutes, { min: 30, max: 720 })}
            </div>
            <label className="flex min-h-12 items-center gap-3 rounded-lg border border-line p-3 text-sm"><input type="checkbox" name="autoAssign" defaultChecked={s.autoAssign} className="h-5 w-5" /><span><b>空いている提携先へ自動で依頼する</b><span className="block text-xs text-muted">オフにすると、予約はすべて「新規受付」になり、管理者が担当を決めます。辞退時の自動再依頼もオフになります。</span></span></label>
            <ConfirmSubmit full confirm={{ title: "予約の設定を保存しますか？", points: ["これから受け付ける予約に新しいルールを使います", "すでに入っている予約は変わりません", "変更前後の内容が監査ログに残ります"], ok: "保存する" }}>設定を保存する</ConfirmSubmit>
          </ActionForm>
        </Card>
      </Section>
      <Section title="施工メニューの作業時間・標準委託費" more={{ href: "/admin/products", label: "商品マスターで変更" }}>
        {services.map((i) => <Card key={i.id} className="flex justify-between text-sm"><span>{i.name}</span><span className="text-muted">作業 {i.workMinutes ?? `未設定(標準${s.defaultWorkMinutes})`}分 ・ 委託費 {i.partnerFee != null ? `¥${i.partnerFee.toLocaleString()}` : "⚠ 未設定"}</span></Card>)}
        <p className="text-xs text-muted">標準委託費が未設定のメニューは、予約時に委託費が入りません（案件の詳細で確認してください）。<Link href="/admin/shifts" className="underline">シフト管理</Link>で提携先の受付時間を登録すると、予約枠になります。</p>
      </Section>
    </>
  );
}
