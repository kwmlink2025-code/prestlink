import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { Card, Section, PageHeader, Pill, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { BannerImageInput } from "@/components/BannerImageInput";
import { BannerView } from "@/components/AdBanner";
import { saveBannerAction, deleteBannerAction } from "@/app/banner-actions";
import { PLACEMENTS, MAX_SHOWN } from "@/lib/banner";
import { todayJST } from "@/lib/dates";
import type { Banner } from "@/lib/domain";

function Fields({ b }: { b?: Banner }) {
  return (
    <ActionForm action={saveBannerAction} className="grid grid-cols-1 gap-3">
      <input type="hidden" name="id" value={b?.id ?? ""} />
      <label className="grid grid-cols-1 gap-1 text-sm">タイトル（必須）<input name="title" required maxLength={60} defaultValue={b?.title} className={input} placeholder="例：年末コーティングキャンペーン" /></label>
      <label className="grid grid-cols-1 gap-1 text-sm">本文<input name="body" maxLength={120} defaultValue={b?.body} className={input} placeholder="例：12月末までのご依頼が対象です" /></label>
      <BannerImageInput initial={b?.imageData} />
      <label className="grid grid-cols-1 gap-1 text-sm">リンク先URL（任意）<input name="linkUrl" type="url" defaultValue={b?.linkUrl} className={input} placeholder="https://" /></label>
      <fieldset className="grid grid-cols-1 gap-2 text-sm">
        <legend className="mb-1">表示する場所（必須）</legend>
        {PLACEMENTS.map((p) => <label key={p.id} className="flex min-h-11 items-center gap-3 rounded-lg border border-line px-3"><input type="checkbox" name="placements" value={p.id} defaultChecked={b ? b.placements.includes(p.id) : true} className="h-5 w-5" />{p.label}</label>)}
      </fieldset>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="grid grid-cols-1 gap-1 text-sm">開始日（任意）<input name="startDate" type="date" defaultValue={b?.startDate} className={input} /></label>
        <label className="grid grid-cols-1 gap-1 text-sm">終了日（任意）<input name="endDate" type="date" defaultValue={b?.endDate} className={input} /></label>
        <label className="grid grid-cols-1 gap-1 text-sm">表示順（小さいほど上）<input name="order" type="number" inputMode="numeric" min={0} max={999} defaultValue={b?.order ?? 0} className={input} /></label>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="active" defaultChecked={b?.active ?? true} className="h-5 w-5" />公開する</label>
      <SubmitButton className="min-h-12 w-full rounded-lg bg-accent px-4 font-semibold text-white" pendingText="保存中…">{b ? "変更を保存する" : "バナーを登録する"}</SubmitButton>
    </ActionForm>
  );
}

const status = (b: Banner, today: string) =>
  !b.active ? "⏸ 非公開" : b.startDate && b.startDate > today ? "⏳ 開始前" : b.endDate && b.endDate < today ? "✕ 期間終了" : "✔ 公開中";

export default async function Banners(props: PageProps<"/admin/banners">) {
  await connection();
  const { saved } = await props.searchParams;
  const list = await repo.banners();
  const today = todayJST();
  return (
    <>
      <PageHeader title="バナー・広告" desc={`取引先の画面の上部に出すお知らせ・広告です。1つの場所に同時に出るのは表示順の上から${MAX_SHOWN}件までです。`} />
      {saved && <p role="status" className="mb-3 rounded-md border border-silver p-2 text-sm">✔ バナーを登録しました</p>}
      <Section title="登録済みのバナー">
        {list.length === 0 && <Card className="text-sm text-muted">まだ登録がありません。下のフォームから登録してください。</Card>}
        {list.map((b) => (
          <Card key={b.id} className="grid grid-cols-1 gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <Pill>{status(b, today)}</Pill>
              <span>{PLACEMENTS.filter((p) => b.placements.includes(p.id)).map((p) => p.label).join("・")}</span>
              <span>{b.startDate || b.endDate ? `${b.startDate ?? ""}〜${b.endDate ?? ""}` : "期間指定なし"}</span>
              <span>表示順 {b.order}</span>
            </div>
            <BannerView b={b} />
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center text-sm text-silver">編集する</summary>
              <div className="pt-2"><Fields key={b.updatedAt} b={b} /></div>
            </details>
            <ActionForm action={deleteBannerAction}>
              <input type="hidden" name="id" value={b.id} />
              <ConfirmSubmit full pendingText="削除中…" confirm={{ title: `「${b.title}」を削除しますか？`, points: ["取引先の画面に表示されなくなります", "操作は監査ログに残ります"], ok: "削除する" }}>削除する</ConfirmSubmit>
            </ActionForm>
          </Card>
        ))}
      </Section>
      <Section title="新しいバナーを登録">
        <Card><Fields key={list.length} /></Card>
      </Section>
    </>
  );
}
