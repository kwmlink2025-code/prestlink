import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { Card, Section, btnPrimary, btnGhost, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { createStatementAction, issueStatementAction, payStatementAction, voidStatementAction } from "@/app/actions";
import { yen, jstDate } from "@/lib/money";

const endOfMonth = () => { const d = new Date(Date.now() + 9 * 3600e3); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10); };
const LABEL = { draft: "下書き", issued: "発行済(未払)", paid: "支払済", void: "取消" } as const;

export default async function Payouts() {
  await connection();
  const cutoff = endOfMonth();
  const today = jstDate(new Date().toISOString());
  const [due, sts] = await Promise.all([repo.payoutsDue(cutoff), repo.statements()]);
  const unpaid = sts.filter((s) => s.status === "issued").reduce((a, s) => a + s.total, 0);
  return (
    <>
      <Section title="未払い委託費（発行済・支払前）">
        <Card className="flex items-center justify-between"><div className="text-2xl font-bold">{yen(unpaid)}</div>
          <a href={`/api/statements/csv?date=${today}`} className="min-h-11 rounded-lg border border-line px-4 py-3 text-sm">振込用CSV</a></Card>
        <p className="text-xs text-muted">銀行振込の自動実行は行いません。CSVを取引銀行へ取り込んで振込後、「支払済にする」を押してください。</p>
      </Section>
      <Section title={`精算対象（締め日 ${cutoff} まで・確定済み未精算）`}>
        {due.length === 0 && <Card className="text-muted">精算対象はありません</Card>}
        {due.map((d) => (
          <Card key={d.partnerId}><div className="flex justify-between"><b>{d.partnerName}</b><span>{d.count}件 / {yen(d.net)}（税抜）</span></div>
            <ActionForm action={createStatementAction} className="mt-2"><input type="hidden" name="partnerId" value={d.partnerId} /><input type="hidden" name="cutoff" value={cutoff} /><SubmitButton className={`${btnGhost} w-full`}>支払明細書の下書きを作成</SubmitButton></ActionForm></Card>
        ))}
      </Section>
      <Section title="支払明細書">
        {sts.map((s) => (
          <Card key={s.id} className="grid gap-2 text-sm">
            <div className="flex items-center justify-between"><b>{s.no ?? "（下書き）"}</b><span className="rounded-full border border-line px-2 text-xs">{LABEL[s.status]}</span></div>
            <div className="text-muted">{s.partnerName} ・ 締め {s.periodEnd} ・ {s.items.length}件</div>
            <div className="flex justify-between"><span>税抜 {yen(s.net)} ＋ 税 {yen(s.tax)}</span><b>{yen(s.total)}</b></div>
            {!s.invoiceRegistered && <div className="text-xs text-muted">※適格請求書発行事業者以外（消費税の上乗せなし）</div>}
            {s.voidReason && <div className="text-xs text-muted">取消理由: {s.voidReason}</div>}
            <div className="flex flex-wrap gap-2">
              <a href={`/api/statements/${s.id}/pdf`} target="_blank" className="min-h-11 rounded-lg border border-line px-4 py-3">PDF</a>
              {s.status === "draft" && <ActionForm action={issueStatementAction}><input type="hidden" name="id" value={s.id} /><SubmitButton className={btnPrimary}>確定して発行</SubmitButton></ActionForm>}
              {s.status === "issued" && <ActionForm action={payStatementAction} className="flex gap-2"><input type="hidden" name="id" value={s.id} /><input name="date" type="date" defaultValue={today} className={input} /><SubmitButton className={btnPrimary}>支払済にする</SubmitButton></ActionForm>}
            </div>
            {(s.status === "draft" || s.status === "issued") && (
              <ActionForm action={voidStatementAction} className="flex gap-2"><input type="hidden" name="id" value={s.id} /><input name="reason" required placeholder="取消理由（必須）" className={input} /><SubmitButton className={btnGhost}>取消</SubmitButton></ActionForm>
            )}
          </Card>
        ))}
      </Section>
    </>
  );
}
