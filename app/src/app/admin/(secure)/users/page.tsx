import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { authBackend } from "@/lib/session";
import { tenantAccounts, ID_RULE, PASSWORD_MIN } from "@/lib/accounts";
import { adminResetAccount } from "@/app/account-actions";
import { Card, Section, PageHeader, Notice, Pill, Empty, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import { jst } from "@/lib/money";

const ROLE = { admin: "管理者", partner: "提携先", customer: "取引先" } as const;

export default async function Users() {
  await connection();
  if (authBackend() !== "firebase") return (<><PageHeader title="アカウント管理" /><Notice tone="warn">デモログイン中はアカウント管理を使えません。Firebaseログイン（AUTH_BACKEND=firebase）のときに使えます。</Notice></>);
  const [accounts, partners, customers] = await Promise.all([tenantAccounts(), repo.partners(), repo.customers()]);
  const whose = (a: (typeof accounts)[number]) => a.role === "partner" ? partners.find((p) => p.id === a.partnerId)?.name : a.role === "customer" ? customers.find((c) => c.id === a.customerId)?.name : undefined;
  return (
    <>
      <PageHeader title="アカウント管理" desc="利用者がパスワードやIDを忘れたときに、管理者が新しく設定し直せます。設定した内容は本人に直接伝えてください。" />
      <Notice>再設定すると、その利用者はすべての端末でログアウトされます。新しいアカウントの追加（招待）は今後追加予定です。</Notice>
      <Section title={`アカウント（${accounts.length}件）`}>
        {accounts.length === 0 && <Empty>アカウントがありません</Empty>}
        {accounts.map((a) => (
          <Card key={a.uid} className="grid grid-cols-1 gap-2 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><div className="text-base font-bold">{a.id}</div><div className="text-xs text-muted">{a.name}{whose(a) ? ` ・ ${whose(a)}` : ""}</div></div>
              <div className="flex gap-1"><Pill>{ROLE[a.role]}</Pill>{a.disabled && <Pill alert>停止中</Pill>}</div>
            </div>
            <div className="text-xs text-muted">最終ログイン {a.lastSignIn ? jst(new Date(a.lastSignIn).toISOString()) : "なし"}</div>
            <details className="rounded-lg border border-line p-2">
              <summary className="min-h-10 cursor-pointer py-2">パスワード・IDを再設定する</summary>
              <ActionForm action={adminResetAccount} className="grid grid-cols-1 gap-3 pt-2">
                <input type="hidden" name="uid" value={a.uid} />
                <label className="grid grid-cols-1 gap-1 text-xs">新しいパスワード（{PASSWORD_MIN}文字以上・変えない場合は空欄）<input name="password" type="text" autoComplete="off" className={input} /></label>
                <label className="grid grid-cols-1 gap-1 text-xs">新しいID（変えない場合は空欄。{ID_RULE}）<input name="newId" type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={input} /></label>
                <ConfirmSubmit full tone="ghost" confirm={{ title: `${a.id} を再設定しますか？`, points: ["入力した新しいパスワード・IDに変更します（空欄の項目は変わりません）", "この利用者はすべての端末でログアウトされます"], note: "新しい情報は本人に直接伝えてください", ok: "再設定する" }}>この内容で再設定する</ConfirmSubmit>
              </ActionForm>
            </details>
          </Card>
        ))}
      </Section>
    </>
  );
}
