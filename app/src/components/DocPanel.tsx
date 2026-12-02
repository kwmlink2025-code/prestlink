import type { Doc } from "@/lib/domain";
import { Card, Section, btnGhost, input } from "./ui";
import { ActionForm } from "./ActionForm";
import { SubmitButton } from "./SubmitButton";
import { reissueDoc, sendDoc } from "@/app/actions";

/** 管理者向け: 納品書の版管理・再発行・送信履歴(送信は記録のみ=外部送信は未接続) */
export function DocPanel({ docs, defaultTo }: { docs: Doc[]; defaultTo?: string }) {
  if (docs.length === 0) return null;
  return (
    <Section title="書類">
      {docs.map((d) => (
        <Card key={d.id} className="grid gap-3 text-sm">
          <div className="font-semibold">納品書 {d.no}</div>
          {d.versions.slice().reverse().map((v) => (
            <div key={v.version} className="flex items-center justify-between gap-2">
              <span className={v.voided ? "text-muted line-through" : ""}>v{v.version} ・ {v.issuedAt.slice(0, 10)} ・ {v.reason}{!v.snapshot.signatureDataUrl && " ・ ⚠サイン要再取得"}</span>
              <a href={`/api/documents/${d.id}/pdf?v=${v.version}`} target="_blank" className="min-h-10 shrink-0 rounded-md border border-line px-3 py-2">PDF</a>
            </div>
          ))}
          <ActionForm action={reissueDoc} className="grid gap-2"><input type="hidden" name="docId" value={d.id} />
            <input name="reason" required placeholder="訂正理由（必須）" className={input} /><SubmitButton className={btnGhost}>訂正して再発行</SubmitButton></ActionForm>
          <ActionForm action={sendDoc} className="grid gap-2"><input type="hidden" name="docId" value={d.id} />
            <input name="to" type="email" inputMode="email" defaultValue={defaultTo} placeholder="送信先メール" className={input} /><SubmitButton className={btnGhost}>送信を記録（テスト・実送信なし）</SubmitButton></ActionForm>
          {d.sends.map((s, i) => <div key={i} className="text-xs text-muted">送信記録(テスト) {s.at.slice(0, 16).replace("T", " ")} → {s.to}（v{s.version}）</div>)}
        </Card>
      ))}
    </Section>
  );
}
