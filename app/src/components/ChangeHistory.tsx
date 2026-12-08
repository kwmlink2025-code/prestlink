import { ChangeDiff } from "./ChangeDiff";
import { ActionForm } from "./ActionForm";
import { ConfirmSubmit } from "./ConfirmSubmit";
import { Card, input } from "./ui";
import { CHANGE_LABEL } from "@/lib/change";
import type { ChangeRequest } from "@/lib/domain";
import type { FormState } from "@/app/actions";

const WHO = { admin: "管理者", customer: "取引先", partner: "提携先" } as const;
const when = (iso: string) => new Date(iso).toLocaleString("ja-JP", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tokyo" });
const who = (b: { role: keyof typeof WHO; name: string }) => (WHO[b.role] === b.name ? b.name : `${WHO[b.role]}（${b.name}）`);

/** 変更申請の履歴。viewer が相手方なら承認・却下、申請者なら取り消しの操作を出す。 */
export function ChangeHistory({ changes, viewer, decide, returnTo }: { changes: ChangeRequest[]; viewer: "admin" | "customer"; returnTo: string; decide: (p: FormState, f: FormData) => Promise<FormState> }) {
  if (changes.length === 0) return null;
  return (
    <div className="grid grid-cols-1 gap-2">
      {[...changes].reverse().map((c) => (
        <Card key={c.id} className={`grid grid-cols-1 gap-2 ${c.status === "pending" ? "border-accent" : ""}`} id={`chg-${c.id}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="text-sm"><b>{CHANGE_LABEL[c.status]}</b>{c.auto && <span className="ml-1 text-muted">（承認不要の項目・自動反映）</span>}
              <div className="text-xs text-muted">{who(c.requestedBy)}が {when(c.requestedAt)} に申請</div></div>
          </div>
          <div className="text-sm">理由：{c.reason}</div>
          <ChangeDiff changes={c.changes} />
          {c.decidedBy && !c.auto && <div className="text-xs text-muted">{WHO[c.decidedBy.role]}が {when(c.decidedAt!)} に{CHANGE_LABEL[c.status].replace(/^\S+ /, "")}{c.decisionNote ? `：${c.decisionNote}` : ""}</div>}
          {c.status === "pending" && (
            <ActionForm action={decide} className="grid grid-cols-1 gap-2">
              <input type="hidden" name="returnTo" value={returnTo} /><input type="hidden" name="orderId" value={c.orderId} /><input type="hidden" name="id" value={c.id} />
              {c.requestedBy.role === viewer ? (
                <ConfirmSubmit name="decision" value="withdraw" tone="ghost" full pendingText="処理中…" confirm={{ title: "この申請を取り消しますか？", points: ["受注の内容は変わりません", "取り消した記録は履歴に残ります"], ok: "取り消す" }}>申請を取り消す</ConfirmSubmit>
              ) : (
                <>
                  <ConfirmSubmit name="decision" value="approve" full pendingText="処理中…" confirm={{ title: "この変更を承認しますか？", points: ["承認すると、受注の内容が変更後の内容になります", "承認した日時と担当者が履歴に残ります", c.changes.some((x) => x.key === "date" || x.key === "startTime") ? "日時が変わるため、担当の提携先への依頼はいったん外れ、日程調整からやり直しになります" : "納品書・請求書には、承認後の内容が使われます"], ok: "承認する" }}>承認する</ConfirmSubmit>
                  <details>
                    <summary className="flex min-h-11 cursor-pointer items-center text-sm text-silver underline">承認しない場合はこちら</summary>
                    <label className="mt-2 grid grid-cols-1 gap-1 text-sm">理由（相手に伝わります）<textarea name="note" rows={2} maxLength={200} className={input} /></label>
                    <div className="mt-2"><ConfirmSubmit name="decision" value="reject" tone="danger" full pendingText="処理中…" confirm={{ title: "この変更を却下しますか？", points: ["受注の内容は変わりません", "却下の理由が相手に伝わります"], ok: "却下する" }}>却下する</ConfirmSubmit></div>
                  </details>
                </>
              )}
            </ActionForm>
          )}
        </Card>
      ))}
    </div>
  );
}

/** 変更の結果メッセージ(?changed= の値) */
export const CHANGED_MSG: Record<string, string> = {
  pending: "✔ 変更を申請しました。相手方の承認をお待ちください。承認されるまで、受注の内容は変わりません。",
  applied: "✔ 変更を反映しました。履歴に記録されています。",
  approved: "✔ 承認しました。変更を反映し、履歴に記録しました。",
  rejected: "✔ 却下しました。受注の内容は変わりません。",
  withdrawn: "✔ 申請を取り消しました。受注の内容は変わりません。",
};
