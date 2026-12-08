import { Card, Section, Row, Pill, Notice } from "./ui";
import { CHANNEL_LABEL, CONFIRM_LABEL, verifyOriginal } from "@/lib/request";
import type { Attachment, Item, Order, OrderOriginal } from "@/lib/domain";
import { yen } from "@/lib/money";

const jst = (iso?: string) => (iso ? new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "medium", timeStyle: "short" }) : "—");

/** 管理者向け: 依頼の記録(誰が・いつ・どの経路で入力したか)と、変更できない依頼原本 */
export function RequestRecord({ order: o, original, attachments, items }: { order: Order; original?: OrderOriginal; attachments: Attachment[]; items: Item[] }) {
  if (!o.receivedAt || !original) {
    return <Section title="依頼の記録"><Card className="text-sm text-muted">この案件は、依頼原本の保存を始める前に受け付けたものです（原本なし・移行前）。受付経路: {CHANNEL_LABEL[o.channel]}</Card></Section>;
  }
  const ok = verifyOriginal(original);
  const name = (id: string) => items.find((i) => i.id === id)?.name ?? original.master.items.find((i) => i.id === id)?.name ?? id;
  const c = o.confirmation;
  const proxy = original.channel !== "app";
  return (
    <Section title="依頼の記録" desc="確定した時点の依頼内容です。後から書き換えられません（変更は履歴として追加されます）。">
      {c && c.state !== "confirmed" && <Notice tone="warn">{CONFIRM_LABEL[c.state]}{c.state === "pending" ? "：取引先が内容を確認するまで、依頼内容は未確認です。" : `：${c.note ?? ""}`}</Notice>}
      <Card className="grid grid-cols-1 gap-1 text-sm">
        <div className="mb-1 flex flex-wrap items-center gap-2"><Pill alert={proxy}>{CHANNEL_LABEL[original.channel]}</Pill>{c && <Pill alert={c.state !== "confirmed"}>{CONFIRM_LABEL[c.state]}</Pill>}<Pill>原本 v{original.version}</Pill><Pill alert={!ok}>{ok ? "✔ 改ざんなし" : "⚠ 内容が一致しません"}</Pill></div>
        <Row k="依頼番号" v={original.no} />
        <Row k="入力した人" v={`${original.enteredBy.name}（${{ admin: "管理者", customer: "取引先", partner: "提携先" }[original.enteredBy.role]}）`} />
        <Row k="依頼元の担当者" v={original.requester.name} />
        {original.input.contactedAt && <Row k="依頼を受けた日時" v={jst(original.input.contactedAt)} />}
        <Row k="システムへの登録日時" v={jst(original.receivedAt)} />
        {c?.at && c.state === "confirmed" && proxy && <Row k="取引先の確認" v={jst(c.at)} />}
        <Row k="施工メニュー" v={name(original.input.menuId)} />
        {original.input.optionItemIds.length > 0 && <Row k="追加オプション" v={original.input.optionItemIds.map(name).join("、")} />}
        <Row k="車種・登録番号" v={`${original.input.vehicle ?? ""}（${original.input.plate || "番号未入力"}）`} />
        {original.input.vin && <Row k="車台番号" v={original.input.vin} />}
        <Row k={original.input.mode === "book" ? "予約した日時" : "希望日"} v={`${original.input.date ?? "未定"} ${original.input.startTime ?? ""}`} />
        {original.input.placeNote && <Row k="施工場所の補足" v={original.input.placeNote} />}
        {original.input.desiredDeadline && <Row k="希望納期" v={original.input.desiredDeadline} />}
        {original.input.note && <Row k="特記事項" v={original.input.note} />}
        {original.input.sourceNote && <div className="mt-2 whitespace-pre-wrap rounded-md bg-surface2 p-2 text-xs"><b>受付内容のメモ：</b>{original.input.sourceNote}</div>}
        <div className="mt-2 text-xs text-muted">確定時の明細：{original.lines.map((l) => `${name(l.itemId)} ${yen(l.unitPrice)}（${l.appliedRule}）`).join("、")}</div>
      </Card>
      {attachments.length > 0 && <Card><div className="mb-2 text-sm font-semibold">添付資料</div><div className="grid grid-cols-3 gap-2">{attachments.map((a) => /* eslint-disable-next-line @next/next/no-img-element */ <a key={a.id} href={a.dataUrl} target="_blank" rel="noopener noreferrer"><img src={a.dataUrl} alt={a.name} className="aspect-square w-full rounded-lg border border-line object-cover" /></a>)}</div></Card>}
    </Section>
  );
}
