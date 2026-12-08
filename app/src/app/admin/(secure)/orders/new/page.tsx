import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { Card, PageHeader, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { ImageAttachments } from "@/components/ImageAttachments";
import { proxyServiceRequest } from "@/app/request-actions";
import { CHANNEL_LABEL, PROXY_CHANNELS } from "@/lib/request";
import { nowLocalJST, todayJST } from "@/lib/dates";

/** 電話・LINE・メールなどで受けた依頼を、管理者が代わりに入力する(取引先入力とは区別して記録) */
export default async function ProxyNew() {
  await connection();
  const [customers, services] = await Promise.all([repo.customers(), repo.items("service")]);
  const today = todayJST();
  const nowJst = nowLocalJST();
  return (
    <>
      <PageHeader title="依頼の代理入力" desc="電話・LINE・メールなどで受けた依頼を入力します。入力すると取引先の画面に「確認待ち」として表示され、取引先が内容を確認します。" back={{ href: "/admin/orders", label: "受注・依頼へ戻る" }} />
      <ActionForm action={proxyServiceRequest} className="grid grid-cols-1 gap-4 pb-8">
        <Card className="grid grid-cols-1 gap-3">
          <div className="text-sm font-semibold">受付の記録</div>
          <label className="grid grid-cols-1 gap-1 text-sm">受付方法（必須）<select name="channel" required className={input}>{PROXY_CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}</select></label>
          <label className="grid grid-cols-1 gap-1 text-sm">依頼を受けた日時（必須）<input name="contactedAt" type="datetime-local" required defaultValue={nowJst} className={input} /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">依頼元の担当者名（必須）<input name="requesterName" required maxLength={40} className={input} placeholder="例：青木 太郎" /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">受付内容のメモ（必須）<textarea name="sourceNote" required rows={4} maxLength={2000} className={input} placeholder="電話の要点、LINE・メールの内容をそのまま貼り付けてください" /></label>
          <ImageAttachments label="関連資料（LINEのスクリーンショットなど）" />
        </Card>
        <Card className="grid grid-cols-1 gap-3">
          <div className="text-sm font-semibold">依頼内容</div>
          <label className="grid grid-cols-1 gap-1 text-sm">取引先・店舗（必須）<select name="target" required className={input}><option value="">選んでください</option>{customers.map((c) => <optgroup key={c.id} label={c.name}>{c.branches.map((b) => <option key={b} value={`${c.id}|${b}`}>{c.name} {b}</option>)}</optgroup>)}</select></label>
          <label className="grid grid-cols-1 gap-1 text-sm">施工メニュー（必須）<select name="itemId" required className={input}><option value="">選んでください</option>{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <fieldset className="grid grid-cols-1 gap-2 text-sm"><legend className="mb-1">追加オプション（任意）</legend>{services.map((s) => <label key={s.id} className="flex min-h-11 items-center gap-3 rounded-lg border border-line px-3"><input type="checkbox" name="optionIds" value={s.id} className="h-5 w-5" />{s.name}</label>)}<p className="text-xs text-muted">施工メニューと同じものは選べません。</p></fieldset>
          <label className="grid grid-cols-1 gap-1 text-sm">車種（必須）<input name="vehicle" required maxLength={40} className={input} /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">登録番号<input name="plate" maxLength={30} className={input} /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">車台番号<input name="vin" maxLength={30} className={input} /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">施工希望日（必須）<input name="consultDate" type="date" min={today} required className={input} /><span className="text-xs text-muted">日時と担当は、受注後に「日時と担当を決めて提携先に依頼する」で決めます。</span></label>
          <label className="grid grid-cols-1 gap-1 text-sm">施工場所の補足<input name="placeNote" maxLength={100} className={input} /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">希望納期<input name="desiredDeadline" type="date" min={today} className={input} /></label>
          <label className="grid grid-cols-1 gap-1 text-sm">特記事項<textarea name="note" rows={3} maxLength={500} className={input} /></label>
        </Card>
        <ConfirmSubmit full pendingText="登録中…" confirm={{ title: "この内容で代理入力しますか？", points: ["受付方法・入力者・日時が記録され、取引先の入力とは区別されます", "依頼の原本として保存され、後から書き換えられません", "取引先の画面に「確認待ち」と表示されます"], ok: "代理入力を登録する" }}>代理入力を登録する</ConfirmSubmit>
      </ActionForm>
    </>
  );
}
