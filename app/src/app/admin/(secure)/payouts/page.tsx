import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { Card, Section, PageHeader, Pill, Row, Empty, Notice, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { createStatementAction, issueStatementAction, payStatementAction, voidStatementAction } from "@/app/actions";
import { yen } from "@/lib/money";
import { endOfMonthJST, todayJST } from "@/lib/dates";

const LABEL = { draft: "下書き", issued: "発行済（未払い）", paid: "支払済", void: "取消" } as const;

export default async function Payouts() {
  await connection();
  const cutoff = endOfMonthJST();
  const today = todayJST();
  const [due, sts] = await Promise.all([repo.payoutsDue(cutoff), repo.statements()]);
  const unpaid = sts.filter((s) => s.status === "issued");
  return (
    <>
      <PageHeader title="委託費の支払" desc="①支払明細書の下書き → ②確定して発行 → ③振込後に「支払済」にする、の順に進めます。" />
      <Notice>銀行振込はこのアプリからは実行しません。「振込用CSV」を銀行のサービスに取り込んで振り込み、終わったら「支払済にする」を押してください。</Notice>
      <div className="mb-6 grid grid-cols-2 gap-2">
        <Card><div className="text-xs text-muted">未払い（発行済み）</div><div className="text-2xl font-bold">{yen(unpaid.reduce((a, s) => a + s.total, 0))}</div><div className="text-xs text-muted">{unpaid.length}件</div></Card>
        <a href={`/api/statements/csv?date=${today}`} className="flex flex-col justify-center rounded-xl border border-line bg-surface p-[var(--pad)] hover:bg-surface2"><span className="font-semibold">⬇ 振込用CSVをダウンロード</span><span className="text-xs text-muted">発行済み・未払いの明細書が対象</span></a>
      </div>

      <Section title="① 支払明細書の下書きを作る" desc={`締め日 ${cutoff} までに確定し、まだ精算していない委託費です`}>
        {due.length === 0 && <Empty>✔ 精算していない委託費はありません</Empty>}
        {due.map((d) => (
          <Card key={d.partnerId} className="grid grid-cols-1 gap-2">
            <div className="flex justify-between"><b>{d.partnerName}</b><span>{d.count}件 ／ {yen(d.net)}（税抜）</span></div>
            <ActionForm action={createStatementAction}><input type="hidden" name="partnerId" value={d.partnerId} /><input type="hidden" name="cutoff" value={cutoff} />
              <ConfirmSubmit full tone="ghost" hint="下書きは提携先に見えません">支払明細書の下書きを作る</ConfirmSubmit></ActionForm>
          </Card>
        ))}
      </Section>

      <Section title="② ③ 支払明細書の一覧">
        {sts.length === 0 && <Empty>支払明細書はまだありません</Empty>}
        {sts.map((s) => (
          <Card key={s.id} className={`grid grid-cols-1 gap-2 text-sm ${s.status === "draft" || s.status === "issued" ? "border-silver" : ""}`}>
            <div className="flex items-center justify-between"><b>{s.no ?? "（下書き・番号未発行）"}</b><Pill alert={s.status === "draft"}>{LABEL[s.status]}</Pill></div>
            <div className="text-muted">{s.partnerName} ・ 締め {s.periodEnd} ・ {s.items.length}件{s.paidAt && ` ・ 支払日 ${s.paidAt}`}</div>
            <Row k={`税抜 ${yen(s.net)} ＋ 消費税 ${yen(s.tax)}`} v={yen(s.total)} strong />
            {!s.invoiceRegistered && <div className="text-xs text-muted">※適格請求書発行事業者ではないため、消費税は上乗せしていません</div>}
            {s.voidReason && <div className="text-xs text-muted">取消理由: {s.voidReason}</div>}
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <a href={`/api/statements/${s.id}/pdf`} target="_blank" className="inline-flex min-h-12 items-center justify-center rounded-lg border border-line px-4">📄 PDFで内容を確認</a>
              {s.status === "draft" && (
                <ActionForm action={issueStatementAction}><input type="hidden" name="id" value={s.id} />
                  <ConfirmSubmit full confirm={{ title: `${s.partnerName} への支払明細書を確定しますか？`, points: [`支払額 ${yen(s.total)} で確定します`, "明細書番号を発行し、提携先の画面に表示されます"], ok: "確定して発行" }}>✔ 確定して発行する</ConfirmSubmit>
                </ActionForm>
              )}
            </div>
            {s.status === "issued" && (
              <ActionForm action={payStatementAction} className="grid grid-cols-1 gap-2"><input type="hidden" name="id" value={s.id} />
                <label className="grid grid-cols-1 gap-1 text-xs">振り込んだ日<input name="date" type="date" defaultValue={today} className={input} /></label>
                <ConfirmSubmit full confirm={{ title: "支払済として記録しますか？", points: [`${s.partnerName} へ ${yen(s.total)} を振り込んだことを記録します`, "提携先の画面で「支払済」と表示されます"], note: "銀行での振込が終わってから押してください", ok: "支払済にする" }}>✔ 振込が終わったので支払済にする</ConfirmSubmit>
              </ActionForm>
            )}
            {(s.status === "draft" || s.status === "issued") && (
              <details className="rounded-lg border border-line p-2">
                <summary className="min-h-10 cursor-pointer py-2 text-muted">この明細書を取り消す</summary>
                <ActionForm action={voidStatementAction} className="grid grid-cols-1 gap-2 pt-2"><input type="hidden" name="id" value={s.id} />
                  <label className="grid grid-cols-1 gap-1 text-xs">取消の理由（必須）<input name="reason" required className={input} /></label>
                  <ConfirmSubmit tone="danger" confirm={{ title: "この支払明細書を取り消しますか？", points: ["明細書を「取消」にします（履歴は残ります）", "含まれていた委託費は、再び精算できる状態に戻ります"], irreversible: true, ok: "取り消す" }}>取り消す</ConfirmSubmit>
                </ActionForm>
              </details>
            )}
          </Card>
        ))}
      </Section>
    </>
  );
}
