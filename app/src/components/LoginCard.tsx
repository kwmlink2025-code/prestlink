import { demoLogin, passwordLogin } from "@/app/session-actions";
import { btnPrimary, Card, input } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/SubmitButton";
import { authBackend, type Role } from "@/lib/session";

export function LoginCard({ role, title, hint }: { role: Role; title: string; hint: string }) {
  const firebase = authBackend() === "firebase";
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-center text-3xl font-bold">Prest<span className="text-accent">Link</span></h1>
      <Card>
        <h2 className="mb-1 text-lg font-semibold">{title}</h2>
        <p className="mb-4 text-sm text-muted">{hint}</p>
        {firebase ? (
          <ActionForm action={passwordLogin} className="grid grid-cols-1 gap-3">
            <input type="hidden" name="area" value={role} />
            <label className="grid grid-cols-1 gap-1 text-sm">メールアドレス<input name="email" type="email" inputMode="email" autoComplete="username" required className={input} /></label>
            <label className="grid grid-cols-1 gap-1 text-sm">パスワード<input name="password" type="password" autoComplete="current-password" required className={input} /></label>
            <SubmitButton className={`${btnPrimary} w-full`} pendingText="ログイン中…">ログイン</SubmitButton>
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
