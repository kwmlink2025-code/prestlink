import type { Doc } from "@/lib/domain";
import { Card, Section, input } from "./ui";
import { ActionForm } from "./ActionForm";
import { ConfirmSubmit } from "./ConfirmSubmit";
import { reissueDoc, sendDoc } from "@/app/actions";

/** 管理者向け: 納品書の版管理・訂正再発行・送信記録(実際のメール送信は未接続) */
export function DocPanel({ docs, defaultTo }: { docs: Doc[]; defaultTo?: string }) {
  if (docs.length === 0) return null;
  return (
    <Section title="納品書" desc="訂正するときは新しい版を発行します（古い版も履歴として残ります）">
      {docs.map((d) => (
        <Card key={d.id} className="grid grid-cols-1 gap-3 text-sm">
          <div className="font-semibold">納品書 {d.no}</div>
          {d.versions.slice().reverse().map((v) => (
            <div key={v.version} className="flex items-center justify-between gap-2">
              <span className={v.voided ? "text-muted line-through" : ""}>第{v.version}版 ・ {v.issuedAt.slice(0, 10)} ・ {v.reason}{!v.snapshot.signatureDataUrl && " ・ ⚠サイン再取得が必要"}</span>
              <a href={`/api/documents/${d.id}/pdf?v=${v.version}`} target="_blank" className="min-h-10 shrink-0 rounded-md border border-line px-3 py-2">PDFを開く</a>
            </div>
          ))}
          <details className="rounded-lg border border-line p-2">
            <summary className="min-h-10 cursor-pointer py-2">訂正して再発行する</summary>
            <ActionForm action={reissueDoc} className="grid grid-cols-1 gap-2 pt-2"><input type="hidden" name="docId" value={d.id} />
              <label className="grid grid-cols-1 gap-1 text-xs">訂正理由（必須・納品書の履歴に残ります）<input name="reason" required className={input} /></label>
              <ConfirmSubmit tone="ghost" confirm={{ title: "納品書を訂正して再発行しますか？", points: ["新しい版の納品書を発行します", "これまでの版は「訂正前」として履歴に残ります"], ok: "再発行する" }}>訂正版を発行する</ConfirmSubmit>
            </ActionForm>
          </details>
          <ActionForm action={sendDoc} className="grid grid-cols-1 gap-2"><input type="hidden" name="docId" value={d.id} />
            <label className="grid grid-cols-1 gap-1 text-xs">送信先メールアドレス<input name="to" type="email" inputMode="email" defaultValue={defaultTo} className={input} /></label>
            <ConfirmSubmit tone="ghost" hint="テスト中のため実際のメールは送られず、送信した記録だけが残ります">送信を記録する（テスト）</ConfirmSubmit>
          </ActionForm>
          {d.sends.map((s, i) => <div key={i} className="text-xs text-muted">送信記録（テスト） {s.at.slice(0, 16).replace("T", " ")} → {s.to}（第{s.version}版）</div>)}
        </Card>
      ))}
    </Section>
  );
}
