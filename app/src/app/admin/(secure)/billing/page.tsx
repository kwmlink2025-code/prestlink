import { connection } from "next/server";
import { randomUUID } from "node:crypto";
import { repo } from "@/lib/repo";
import { Card, Section, PageHeader, Pill, Row, Empty, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { createInvoiceDraft, issueInvoiceAction, voidInvoiceAction, recordPaymentAction } from "@/app/actions";
import { yen } from "@/lib/money";
import { balanceOf, paymentStatus } from "@/lib/billing";
import { endOfMonthJST, todayJST } from "@/lib/dates";

export default async function Billing() {
  await connection();
  const cutoff = endOfMonthJST();
  const [billable, invoices, payments, customers] = await Promise.all([repo.billable(cutoff), repo.invoices(), repo.payments(), repo.customers()]);
  const receivable = invoices.filter((i) => i.status === "issued").reduce((s, i) => s + balanceOf(i), 0);
  const drafts = invoices.filter((i) => i.status === "draft");
  return (
    <>
      <PageHeader title="請求・入金" desc="①請求書の下書きを作る → ②内容を確認して確定 → ③入金を登録、の順に進めます。" />
      <div className="mb-6 grid grid-cols-2 gap-2 md:grid-cols-3">
        <Card><div className="text-xs text-muted">売掛金残高（未入金）</div><div className="text-2xl font-bold">{yen(receivable)}</div></Card>
        <Card className={billable.length > 0 ? "border-silver" : ""}><div className="text-xs text-muted">① 請求書にまとめていない取引先</div><div className="text-2xl font-bold">{billable.length}社</div></Card>
        <Card className={drafts.length > 0 ? "border-accent" : ""}><div className="text-xs text-muted">② 確定待ちの下書き</div><div className="text-2xl font-bold">{drafts.length}件</div>{drafts.length > 0 && <div className="text-xs text-accent">⚠ 確認して確定してください</div>}</Card>
      </div>

      <Section title="① 請求書の下書きを作る" desc={`締め日 ${cutoff} までに納品完了し、まだ請求していない取引です`}>
        {billable.length === 0 && <Empty>✔ 請求していない取引はありません</Empty>}
        {billable.map((b) => (
          <Card key={b.customerId} className="grid grid-cols-1 gap-2">
            <div className="flex justify-between"><b>{b.customerName}</b><span>{b.count}件 ／ {yen(b.net)}（税抜）</span></div>
            <ActionForm action={createInvoiceDraft}><input type="hidden" name="customerId" value={b.customerId} /><input type="hidden" name="cutoff" value={cutoff} />
              <ConfirmSubmit full tone="ghost" hint="下書きはまだ取引先に見えません。確定するまで番号も付きません">請求書の下書きを作る</ConfirmSubmit></ActionForm>
          </Card>
        ))}
      </Section>

      <Section title="② 請求書の一覧（確定・取消）">
        {invoices.length === 0 && <Empty>請求書はまだありません</Empty>}
        {invoices.map((i) => {
          const st = i.status === "draft" ? "下書き" : i.status === "void" ? "取消" : paymentStatus(i);
          return (
            <Card key={i.id} className={`grid grid-cols-1 gap-2 text-sm ${i.status === "draft" ? "border-accent" : ""}`}>
              <div className="flex items-center justify-between"><b>{i.no ?? "（下書き・番号未発行）"}</b><Pill alert={i.status === "draft"}>{st}</Pill></div>
              <div className="text-muted">{i.customerName} ・ 締め {i.periodEnd} ・ 支払期限 {i.dueDate}</div>
              <Row k={`税込（${i.lines.length}明細）`} v={yen(i.gross)} />
              {i.status === "issued" && <Row k="未入金" v={yen(balanceOf(i))} strong />}
              {i.voidReason && <div className="text-xs text-muted">取消理由: {i.voidReason}</div>}
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                <a href={`/api/invoices/${i.id}/pdf`} target="_blank" className="inline-flex min-h-12 items-center justify-center rounded-lg border border-line px-4">📄 PDFで内容を確認</a>
                {i.status === "draft" && (
                  <ActionForm action={issueInvoiceAction}><input type="hidden" name="id" value={i.id} />
                    <ConfirmSubmit full confirm={{ title: `${i.customerName} 宛の請求書を確定しますか？`, points: [`請求金額 ${yen(i.gross)}（税込）で確定します`, "請求書番号を発行し、取引先の画面に表示されます", "確定後は金額を直接変更できません（取消して作り直します）"], ok: "確定して番号を発行" }}>
                      ✔ 請求書を確定する（番号発行）
                    </ConfirmSubmit>
                  </ActionForm>
                )}
              </div>
              {i.status !== "void" && i.paid === 0 && (
                <details className="rounded-lg border border-line p-2">
                  <summary className="min-h-10 cursor-pointer py-2 text-muted">この請求書を取り消す</summary>
                  <ActionForm action={voidInvoiceAction} className="grid grid-cols-1 gap-2 pt-2"><input type="hidden" name="id" value={i.id} />
                    <label className="grid grid-cols-1 gap-1 text-xs">取消の理由（必須・履歴に残ります）<input name="reason" required className={input} /></label>
                    <ConfirmSubmit tone="danger" confirm={{ title: "この請求書を取り消しますか？", points: ["請求書を「取消」にします（削除はされず履歴に残ります）", "含まれていた取引は、再び請求できる状態に戻ります"], irreversible: true, ok: "取り消す" }}>取り消す</ConfirmSubmit>
                  </ActionForm>
                </details>
              )}
            </Card>
          );
        })}
      </Section>

      <Section title="③ 入金を登録する" desc="入金額は、古い請求書から順に自動で充当されます">
        <Card>
          <ActionForm action={recordPaymentAction} className="grid grid-cols-1 gap-3">
            <input type="hidden" name="requestKey" value={randomUUID()} />
            <label className="grid grid-cols-1 gap-1 text-sm">入金した取引先<select name="customerId" className={input}>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <div className="grid grid-cols-2 gap-2">
              <label className="grid grid-cols-1 gap-1 text-sm">入金額（円）<input name="amount" type="number" inputMode="numeric" min={1} required className={input} /></label>
              <label className="grid grid-cols-1 gap-1 text-sm">振込手数料（差し引かれた額）<input name="fee" type="number" inputMode="numeric" min={0} defaultValue={0} className={input} /></label>
              <label className="grid grid-cols-1 gap-1 text-sm">入金日<input name="date" type="date" defaultValue={todayJST()} className={input} /></label>
              <label className="grid grid-cols-1 gap-1 text-sm">方法<select name="method" className={input}><option value="bank">銀行振込</option><option value="cash">現金</option><option value="other">その他</option></select></label>
            </div>
            <ConfirmSubmit full confirm={{ title: "入金を登録しますか？", points: ["入力した金額を入金として記録します", "古い請求書から順に充当し、多い分は「未充当」として残します"], note: "誤って登録した場合は管理者に連絡してください（取消機能は今後追加予定）", ok: "入金を登録する" }}>入金を登録する</ConfirmSubmit>
          </ActionForm>
        </Card>
        {payments.length > 0 && <h4 className="mt-2 text-xs text-muted">最近の入金</h4>}
        {payments.slice(0, 10).map((p) => <Card key={p.id} className="text-sm"><Row k={`${p.date} ・ ${customers.find((c) => c.id === p.customerId)?.name}`} v={<b>{yen(p.amount)}</b>} /><div className="text-xs text-muted">充当先: {p.allocations.map((a) => `${a.invoiceNo ?? a.invoiceId} ${yen(a.amount)}`).join("、") || "なし"}{p.fee > 0 && ` ・ 手数料 ${yen(p.fee)}`}{p.unallocated > 0 && ` ・ ⚠ 未充当（過入金） ${yen(p.unallocated)}`}</div></Card>)}
      </Section>
    </>
  );
}
