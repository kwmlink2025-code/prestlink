import { connection } from "next/server";
import { randomUUID } from "node:crypto";
import { repo } from "@/lib/repo";
import { Card, Section, btnPrimary, btnGhost, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { createInvoiceDraft, issueInvoiceAction, voidInvoiceAction, recordPaymentAction } from "@/app/actions";
import { yen, jstDate } from "@/lib/money";
import { balanceOf, paymentStatus } from "@/lib/billing";

const endOfMonth = () => { const d = new Date(Date.now() + 9 * 3600e3); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10); };

export default async function Billing() {
  await connection();
  const cutoff = endOfMonth();
  const [billable, invoices, payments, customers] = await Promise.all([repo.billable(cutoff), repo.invoices(), repo.payments(), repo.customers()]);
  const receivable = invoices.filter((i) => i.status === "issued").reduce((s, i) => s + balanceOf(i), 0);
  return (
    <>
      <Section title="売掛金残高（確定済み請求の未入金）"><Card><div className="text-2xl font-bold">{yen(receivable)}</div></Card></Section>
      <Section title={`請求対象（締め日 ${cutoff} まで・納品完了済み未請求）`}>
        {billable.length === 0 && <Card className="text-muted">請求対象はありません</Card>}
        {billable.map((b) => (
          <Card key={b.customerId}><div className="flex justify-between"><b>{b.customerName}</b><span>{b.count}件 / {yen(b.net)}（税抜）</span></div>
            <ActionForm action={createInvoiceDraft} className="mt-2"><input type="hidden" name="customerId" value={b.customerId} /><input type="hidden" name="cutoff" value={cutoff} /><SubmitButton className={`${btnGhost} w-full`}>請求書の下書きを作成</SubmitButton></ActionForm></Card>
        ))}
      </Section>
      <Section title="請求書">
        {invoices.map((i) => (
          <Card key={i.id} className="grid gap-2 text-sm">
            <div className="flex items-center justify-between"><b>{i.no ?? "（下書き）"}</b><span className="rounded-full border border-line px-2 text-xs">{i.status === "draft" ? "下書き" : i.status === "void" ? "取消" : paymentStatus(i)}</span></div>
            <div className="text-muted">{i.customerName} ・ 締め {i.periodEnd} ・ 期限 {i.dueDate}</div>
            <div className="flex justify-between"><span>税込 {yen(i.gross)}（{i.lines.length}明細）</span><span>残高 {yen(i.status === "issued" ? balanceOf(i) : 0)}</span></div>
            {i.voidReason && <div className="text-xs text-muted">取消理由: {i.voidReason}</div>}
            <div className="flex flex-wrap gap-2">
              <a href={`/api/invoices/${i.id}/pdf`} target="_blank" className="min-h-11 rounded-lg border border-line px-4 py-3">PDF</a>
              {i.status === "draft" && <ActionForm action={issueInvoiceAction}><input type="hidden" name="id" value={i.id} /><SubmitButton className={btnPrimary}>確定して番号を発行</SubmitButton></ActionForm>}
            </div>
            {i.status !== "void" && i.paid === 0 && (
              <ActionForm action={voidInvoiceAction} className="flex gap-2"><input type="hidden" name="id" value={i.id} /><input name="reason" required placeholder="取消理由（必須）" className={input} /><SubmitButton className={btnGhost}>取消</SubmitButton></ActionForm>
            )}
          </Card>
        ))}
      </Section>
      <Section title="入金登録（古い請求書から自動で消込）">
        <Card>
          <ActionForm action={recordPaymentAction} className="grid gap-2">
            <input type="hidden" name="requestKey" value={randomUUID()} />
            <select name="customerId" className={input}>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <input name="amount" type="number" inputMode="numeric" min={1} required placeholder="入金額" className={input} />
            <input name="fee" type="number" inputMode="numeric" min={0} placeholder="振込手数料（差引かれた額）" className={input} />
            <input name="date" type="date" defaultValue={jstDate(new Date().toISOString())} className={input} />
            <select name="method" className={input}><option value="bank">銀行振込</option><option value="cash">現金</option><option value="other">その他</option></select>
            <SubmitButton className={btnPrimary}>入金を登録</SubmitButton>
          </ActionForm>
        </Card>
        {payments.slice(0, 10).map((p) => <Card key={p.id} className="text-sm"><div className="flex justify-between"><span>{p.date} ・ {customers.find((c) => c.id === p.customerId)?.name}</span><b>{yen(p.amount)}</b></div><div className="text-xs text-muted">{p.allocations.map((a) => `${a.invoiceNo ?? a.invoiceId} ${yen(a.amount)}`).join("、") || "充当先なし"}{p.fee > 0 && ` ・ 手数料 ${yen(p.fee)}`}{p.unallocated > 0 && ` ・ ⚠ 未充当(過入金) ${yen(p.unallocated)}`}</div></Card>)}
      </Section>
    </>
  );
}
