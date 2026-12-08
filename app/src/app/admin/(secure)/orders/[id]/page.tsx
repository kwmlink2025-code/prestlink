import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { repo } from "@/lib/repo";
import { Card, Section, StatusBadge, PageHeader, Row, input } from "@/components/ui";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { ActionForm } from "@/components/ActionForm";
import { yen } from "@/lib/money";
import { totals } from "@/lib/order";
import { advance, deliverOrder } from "@/app/actions";
import { DocPanel } from "@/components/DocPanel";
import { assignServiceAction } from "@/app/schedule-actions";
import { busyOf, slotsForDate, workMinutesOf } from "@/lib/booking";
import { fmtMD, fmtYMD, nowMinJST, todayJST, toMin } from "@/lib/dates";
import type { Order } from "@/lib/domain";
import { CHANNEL_LABEL } from "@/lib/request";
import { RequestRecord } from "@/components/RequestRecord";
import { ChangeHistory, CHANGED_MSG } from "@/components/ChangeHistory";
import { adminDecideChange } from "@/app/change-actions";
import { canChange } from "@/lib/change";

function nextStep(o: Order): { text: string; link?: { href: string; label: string } } {
  const svc = o.kind === "service";
  switch (o.status) {
    case "new": return { text: svc ? "依頼内容を確認し、問題なければ「日程調整へ進める」を押してください。" : "在庫を確認し、問題なければ「受注を承認する」を押してください。" };
    case "scheduling": return { text: "日時と担当する提携先を決めて、作業を依頼してください（下の「日時と担当を決めて提携先に依頼する」）。", link: { href: "#assign", label: "日時と担当を決める" } };
    case "pending_approval": return { text: "提携先の承認を待っています。承認されると「施工確定」、辞退された場合は空いている別の提携先に自動で再依頼します。" };
    case "confirmed": return svc ? { text: "施工日に提携先が作業を開始します。対応は不要です。" } : { text: "商品を届けたら「納品完了にする」を押してください。在庫が減ります。" };
    case "in_progress": return { text: "提携先が施工中です。完了報告と受領サインを待っています。" };
    case "awaiting_receipt": return { text: "提携先が受領サインを取得すると、納品書が自動で発行されます。" };
    case "delivered": return { text: "納品完了です。締め日に請求書へまとめます。", link: { href: "/admin/billing", label: "請求・入金へ" } };
    default: return { text: "この案件はキャンセルされています。" };
  }
}

export default async function Detail(props: PageProps<"/admin/orders/[id]">) {
  await connection();
  const { id } = await props.params;
  const sp = await props.searchParams;
  const o = await repo.order(id);
  if (!o) notFound();
  const [items, partners, stock, report, docs, customers, original, attachments] = await Promise.all([repo.items(), repo.partners(), repo.stock(), repo.report(id), repo.docs({ orderId: id }), repo.customers(), repo.original(id), repo.attachments(id)]);
  const changes = await repo.changes(id);
  const p = partners.find((x) => x.id === o.partnerId);
  const c = customers.find((x) => x.id === o.customerId);
  const t = totals(o);
  const next = nextStep(o);
  // ---- 日時と担当を決める(施工・未確定のとき) ----
  const canAssign = o.kind === "service" && ["new", "reviewing", "scheduling", "pending_approval"].includes(o.status);
  const today = todayJST();
  const aDate = /^\d{4}-\d{2}-\d{2}$/.test(String(sp.d)) ? String(sp.d) : o.date && o.date >= today ? o.date : today;
  let byPartner: [string, string[]][] = [];
  let dur = 0;
  if (canAssign) {
    const [settings, allOrders, appts, shifts] = await Promise.all([repo.bookingSettings(), repo.orders({ kind: "service" }), repo.appointments({ ownerType: "partner", from: aDate, to: aDate }), repo.shifts({ from: aDate, to: aDate })]);
    const item = items.find((i) => i.id === o.lines[0].itemId)!;
    dur = o.startTime && o.endTime ? toMin(o.endTime) - toMin(o.startTime) : workMinutesOf(item, settings);
    const slots = slotsForDate({ date: aDate, durationMin: dur, shifts, busy: busyOf(allOrders.filter((x) => x.id !== o.id), appts), settings, nowMin: aDate === today ? nowMinJST() : undefined });
    byPartner = partners.map((pt) => [pt.id, slots.filter((sl) => sl.partnerIds.includes(pt.id)).map((sl) => sl.start)] as [string, string[]]).filter(([, st]) => st.length > 0);
  }
  const open = o.status !== "cancelled" && o.status !== "delivered";
  return (
    <>
      {sp.created === "proxy" && <p role="status" className="mb-3 rounded-md border border-silver p-3 text-sm">✔ 代理入力で受け付けました。取引先の画面に「確認待ち」として表示されます。</p>}
      <PageHeader title={`${o.kind === "service" ? "施工" : "商品注文"} ${o.no}`} desc={`${c?.name ?? ""} ${o.branchName}`} back={{ href: "/admin/orders", label: "受注・依頼の一覧へ戻る" }} />

      <Card className={`mb-4 ${open ? "border-silver" : ""}`}>
        <div className="mb-1 flex items-center justify-between gap-2"><span className="text-sm font-semibold">次にやること</span><StatusBadge s={o.status} /></div>
        <p className="text-sm">{next.text}</p>
        {next.link && <Link href={next.link.href} className="mt-2 inline-flex min-h-11 items-center text-sm text-silver underline">{next.link.label} ›</Link>}
      </Card>

      <Card className="mb-4 grid grid-cols-1 gap-1 text-sm">
        {o.vehicle && <Row k="車両" v={`${o.vehicle}（${o.plate || "番号未登録"}）`} />}
        <Row k={o.kind === "service" ? "施工日" : "納品希望日"} v={`${o.date ? fmtYMD(o.date) : "未定"} ${o.startTime ?? ""}${o.endTime ? `–${o.endTime}` : ""}`} />
        {o.place && <Row k="場所" v={o.place} />}
        {o.deliveryMethod && <Row k="配送方法" v={o.deliveryMethod === "own" ? "自社配達" : "宅配便"} />}
        <Row k="受付経路" v={CHANNEL_LABEL[o.channel]} />
        {o.note && <div className="mt-2 rounded-md bg-surface2 p-2">備考：{o.note}</div>}
      </Card>

      {sp.changed && <p role="status" className="mb-3 rounded-md border border-silver p-3 text-sm">{CHANGED_MSG[String(sp.changed)] ?? ""}</p>}
      {o.changePending && <p role="alert" className="mb-3 rounded-md border border-accent p-3 text-sm text-accent">⏳ 承認待ちの変更申請があります。処理が終わるまで、納品完了・納品書の発行はできません。</p>}
      {o.kind === "service" && <RequestRecord order={o} original={original} attachments={attachments} items={items} />}

      <Section title="変更履歴・変更申請" desc="受注の内容を変えるときは、変更前・変更後を残して申請します。車種・日時・数量・場所・金額の変更は、取引先の承認が必要です">
        {canChange(o) && !o.changePending && <Link href={`/admin/orders/${o.id}/change`} className="mb-2 inline-flex min-h-12 items-center rounded-lg border border-line bg-surface2 px-4 font-semibold">✎ 内容の変更を申請する</Link>}
        {changes.length === 0 ? <Card className="text-sm text-muted">変更の履歴はありません（受付時の内容のままです）</Card> : <ChangeHistory changes={changes} viewer="admin" returnTo={`/admin/orders/${o.id}`} decide={adminDecideChange} />}
      </Section>

      <Section title="明細" desc="受注時の価格で固定されています（後から価格表を変えても変わりません）">
        {o.lines.map((l) => {
          const item = items.find((i) => i.id === l.itemId)!;
          const st = stock.find((s) => s.item.id === l.itemId);
          const short = o.kind === "product" && o.status !== "delivered" && st && st.available < 0;
          return (
            <Card key={l.itemId} className="grid grid-cols-1 gap-0.5 text-sm">
              <div className="font-semibold">{item.name}</div>
              <Row k="数量（うち納品済）" v={`${l.qty}${item.unit}（${l.deliveredQty}）`} />
              <Row k="定価 → 販売単価" v={<>{yen(l.listPrice)} → <b>{yen(l.unitPrice)}</b></>} />
              <Row k="適用価格 / 税率" v={`${l.appliedRule === "standard" ? "標準販売価格" : `取引先別ルール ${l.appliedRule}`} / ${l.taxRate}%`} />
              {short && <div className="mt-1 text-accent">⚠ 在庫不足（販売可能 {st!.available}）— 入庫または取り寄せが必要です</div>}
            </Card>
          );
        })}
        <Card className="grid grid-cols-1 gap-0.5 text-sm">
          <Row k="小計（税抜）" v={yen(t.net)} />
          <Row k="消費税" v={yen(t.tax)} />
          <Row k="合計（税込）" v={yen(t.gross)} strong />
          {o.feeSnapshot != null && <Row k="提携先への委託費（税抜）" v={yen(o.feeSnapshot)} />}
        </Card>
      </Section>

      {o.kind === "service" && (
        <Section title="担当する提携先">
          <Card className="text-sm">
            {p ? <><div className="font-semibold">{p.name}</div><div>{o.assignment === "pending" ? "⏳ 回答待ち" : o.assignment === "approved" ? "✔ 承認済み" : o.assignment === "declined" ? "✕ 辞退" : "未依頼"}</div><div className="text-muted">{p.invoiceRegistered ? `適格請求書発行事業者 ${p.invoiceNo}` : "適格請求書発行事業者ではありません"}</div></> : <>未割当</>}
          </Card>
        </Section>
      )}

      {report && (
        <Section title="施工の作業報告">
          <Card className="grid grid-cols-1 gap-2 text-sm">
            <div className="text-muted">開始 {report.startedAt?.slice(11, 16) ?? "—"} ／ 完了 {report.completedAt?.slice(11, 16) ?? "—"}</div>
            {([["施工前の写真", report.before], ["施工後の写真", report.after]] as const).map(([label, ph]) => ph.length > 0 && (
              <div key={label}><div className="mb-1 text-xs text-muted">{label}</div><div className="grid grid-cols-4 gap-1">{ph.map((x, i) => (
                // eslint-disable-next-line @next/next/no-img-element -- dataURL(デモ)。本番はStorageの署名URL
                <img key={i} src={x.dataUrl} alt={`${label}${i + 1}`} className="aspect-square rounded object-cover" />
              ))}</div></div>
            ))}
            {report.materials.length > 0 && <div>使用した材料: {report.materials.map((m) => `${items.find((i) => i.id === m.itemId)?.name} ${m.qty}（標準${m.std}）`).join("、")}</div>}
            {report.additionalWork && <div className="rounded border border-accent p-2">⚠ 追加作業の申告: {report.additionalWork}（金額への反映は管理者が確認）</div>}
            {report.issues && <div>問題点: {report.issues}</div>}
            {report.signature && <div className="flex items-center gap-2"><span>受領者: {report.signature.receiverName}</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={report.signature.dataUrl} alt="受領サイン" className="h-12 rounded bg-white" />
            </div>}
          </Card>
        </Section>
      )}

      {canAssign && (
        <section id="assign" className="mb-6 scroll-mt-20">
          <h3 className="mb-1 text-sm font-semibold text-silver">日時と担当を決めて提携先に依頼する</h3>
          <p className="mb-2 text-xs text-muted">シフトに空きがある提携先と開始時間を表示しています（作業時間 約{Math.round(dur / 6) / 10}時間・前後の移動時間を考慮）。依頼すると提携先の回答待ちになります。</p>
          <Card className="grid grid-cols-1 gap-3">
            <form className="flex items-end gap-2" action={`#assign`}>
              <label className="grid flex-1 grid-cols-1 gap-1 text-sm">日付<input name="d" type="date" defaultValue={aDate} min={today} className={input} /></label>
              <button className="min-h-12 shrink-0 rounded-lg border border-line bg-surface2 px-4 font-semibold">空きを表示</button>
            </form>
            {byPartner.length === 0 && <p className="rounded-lg border border-line p-3 text-sm text-muted">{fmtMD(aDate)} に空いている提携先はいません。別の日付を選ぶか、下の「シフト外で依頼する」を使ってください。</p>}
            {byPartner.map(([pid, starts]) => (
              <ActionForm key={pid} action={assignServiceAction} className="grid grid-cols-1 gap-2 rounded-lg border border-line p-2 sm:grid-cols-[1fr_auto] sm:items-end">
                <input type="hidden" name="orderId" value={o.id} /><input type="hidden" name="partnerId" value={pid} /><input type="hidden" name="date" value={aDate} />
                <label className="grid grid-cols-1 gap-1 text-sm"><span><b>{partners.find((x) => x.id === pid)?.name}</b>　空き {starts.length}枠</span>
                  <select name="start" className={input} defaultValue={o.date === aDate && o.startTime && starts.includes(o.startTime) ? o.startTime : starts[0]}>{starts.map((t) => <option key={t} value={t}>{t} 開始</option>)}</select></label>
                <ConfirmSubmit confirm={{ title: `${partners.find((x) => x.id === pid)?.name} に依頼しますか？`, points: [`${fmtMD(aDate)} の選んだ時間で作業を依頼します`, "提携先の回答待ちになり、承認されると施工確定になります", o.partnerId && o.partnerId !== pid ? "現在の依頼先からは外れます" : "取引先の画面にも日時が表示されます"], ok: "依頼する" }}>この提携先に依頼</ConfirmSubmit>
              </ActionForm>
            ))}
            <details className="rounded-lg border border-line p-2">
              <summary className="min-h-10 cursor-pointer py-2 text-sm text-muted">シフト外・時間指定で依頼する（例外）</summary>
              <ActionForm action={assignServiceAction} className="grid grid-cols-1 gap-2 pt-2">
                <input type="hidden" name="orderId" value={o.id} />
                <div className="grid grid-cols-3 gap-2">
                  <label className="grid grid-cols-1 gap-1 text-xs">提携先<select name="partnerId" className={input}>{partners.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
                  <label className="grid grid-cols-1 gap-1 text-xs">日付<input name="date" type="date" defaultValue={aDate} required className={input} /></label>
                  <label className="grid grid-cols-1 gap-1 text-xs">開始<input name="start" type="time" step={900} defaultValue={o.startTime ?? "09:00"} required className={input} /></label>
                </div>
                <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="force" className="h-5 w-5" />シフト外・他の予定と重なっていても依頼する</label>
                <ConfirmSubmit tone="ghost" confirm={{ title: "指定した日時で依頼しますか？", points: ["指定した提携先・日時で作業を依頼します", "チェックを入れた場合、シフト外や時間の重なりがあっても依頼します"], ok: "依頼する" }}>指定した日時で依頼する</ConfirmSubmit>
              </ActionForm>
            </details>
          </Card>
        </section>
      )}

      <DocPanel docs={docs} defaultTo={c?.email} />

      {open && (
        <Section title="この案件の操作">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {o.kind === "product" && o.status !== "new" && (
              <ActionForm action={deliverOrder}>
                <input type="hidden" name="id" value={o.id} />
                <ConfirmSubmit full hint="商品をお届けしたあとに押してください" pendingText="記録中…"
                  confirm={{ title: "この注文を「納品完了」にしますか？", points: ["未納品の数量ぶん、在庫を減らします（販売出庫）", "売上の計上対象になり、次の請求書に含まれます"], irreversible: true, ok: "納品完了にする" }}>
                  ✔ 納品完了にする
                </ConfirmSubmit>
              </ActionForm>
            )}
            <form action={advance} className="contents">
              <input type="hidden" name="id" value={o.id} />
              {o.status === "new" && o.kind === "product" && (
                <ConfirmSubmit full name="status" value="confirmed" hint="在庫を引き当て、納品の準備に入ります"
                  confirm={{ title: "この注文を受注として承認しますか？", points: ["注文の数量ぶん在庫を引き当てます（販売可能数が減ります）", "取引先の画面で「施工確定／受注確定」と表示されます"], ok: "受注を承認する" }}>
                  ✔ 受注を承認する
                </ConfirmSubmit>
              )}
              {o.status === "new" && o.kind === "service" && (
                <ConfirmSubmit full name="status" value="scheduling" hint="内容を確認済みにして、日程・担当の調整に進みます"
                  confirm={{ title: "依頼内容を確認済みにしますか？", points: ["状態が「日程調整中」に変わります", "取引先の画面にも反映されます"], ok: "日程調整へ進める" }}>
                  内容OK → 日程調整へ進める
                </ConfirmSubmit>
              )}
              {o.kind === "service" && o.status === "awaiting_receipt" && (
                <ConfirmSubmit full tone="ghost" name="status" value="delivered" hint="サインが取れない場合だけ使います。納品書は発行されません"
                  confirm={{ title: "受領サインなしで納品完了にしますか？", points: ["受領サインなしで「納品完了」として記録します", "納品書は自動発行されません"], irreversible: true, ok: "サインなしで完了にする" }}>
                  サインなしで納品完了にする
                </ConfirmSubmit>
              )}
              <ConfirmSubmit full tone="danger" name="status" value="cancelled" hint="取引先・提携先の画面にも「キャンセル」と表示されます"
                confirm={{ title: `${o.no} をキャンセルしますか？`, points: ["この案件の状態を「キャンセル」にします", "履歴は削除されずに残ります"], irreversible: true, ok: "キャンセルする" }}>
                ✕ この案件をキャンセルする
              </ConfirmSubmit>
            </form>
          </div>
        </Section>
      )}
    </>
  );
}
