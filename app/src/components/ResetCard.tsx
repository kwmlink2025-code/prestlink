import Link from "next/link";
import { requestReset } from "@/app/account-actions";
import { Card, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmSubmit } from "@/components/ConfirmSubmit";
import type { Role } from "@/lib/session";

/** パスワードを忘れた場合の再設定(未ログインで利用) */
export function ResetCard({ role }: { role: Role }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-center text-3xl font-bold">Prest<span className="text-accent">Link</span></h1>
      <Card>
        <h2 className="mb-1 text-lg font-semibold">パスワードを忘れた場合</h2>
        <p className="mb-4 text-sm text-muted">登録したメールアドレスを入力すると、パスワード再設定用のメールが届きます。メールに書かれたリンクから新しいパスワードを設定してください。</p>
        <ActionForm action={requestReset} className="grid grid-cols-1 gap-3">
          <label className="grid grid-cols-1 gap-1 text-sm">ID またはメールアドレス<input name="email" type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" required className={input} /></label>
          <ConfirmSubmit full pendingText="送信中…">再設定メールを送る</ConfirmSubmit>
        </ActionForm>
        <p className="mt-4 text-xs text-muted">メールアドレスではない短いIDをお使いの方、またはメールが届かない方は、管理者にパスワードの再設定を依頼してください（管理者は「アカウント管理」から再設定できます）。</p>
      </Card>
      <Link href={`/${role}/login`} className="flex min-h-11 items-center justify-center text-sm text-silver underline">‹ ログイン画面に戻る</Link>
    </main>
  );
}
