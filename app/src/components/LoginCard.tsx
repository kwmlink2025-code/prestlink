import Link from "next/link";
import { demoLogin, passwordLogin } from "@/app/session-actions";
import { btnPrimary, Card, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { authBackend, type Role } from "@/lib/session";

const NOTICE: Record<string, string> = {
  password: "パスワードを変更しました。新しいパスワードでログインしてください。",
  id: "ログインIDを変更しました。新しいIDでログインしてください。",
};

export function LoginCard({ role, title, hint, notice, banner }: { role: Role; title: string; hint: string; notice?: string; banner?: React.ReactNode }) {
  const firebase = authBackend() === "firebase";
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 p-6">
      {banner}
      <h1 className="text-center text-3xl font-bold">Prest<span className="text-accent">Link</span></h1>
      {notice && NOTICE[notice] && <p role="status" className="rounded-md border border-silver p-3 text-sm">✔ {NOTICE[notice]}</p>}
      <Card>
        <h2 className="mb-1 text-lg font-semibold">{title}</h2>
        <p className="mb-4 text-sm text-muted">{hint}</p>
        {firebase ? (
          <ActionForm action={passwordLogin} className="grid grid-cols-1 gap-3">
            <input type="hidden" name="area" value={role} />
            <label className="grid grid-cols-1 gap-1 text-sm">ID またはメールアドレス<input name="email" type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" required className={input} /></label>
            <label className="grid grid-cols-1 gap-1 text-sm">パスワード<input name="password" type="password" autoComplete="current-password" required className={input} /></label>
            <SubmitButton className={`${btnPrimary} w-full`} pendingText="ログイン中…">ログイン</SubmitButton>
            <Link href={`/${role}/login/reset`} className="flex min-h-11 items-center justify-center text-sm text-silver underline">パスワードを忘れた場合</Link>
          </ActionForm>
        ) : (
          <form action={demoLogin} className="grid grid-cols-1 gap-3">
            <input type="hidden" name="role" value={role} />
            <button className={`${btnPrimary} w-full`}>デモとしてログイン</button>
            <p className="text-xs text-muted">※デモ用の仮ログインです。</p>
          </form>
        )}
      </Card>
    </main>
  );
}
