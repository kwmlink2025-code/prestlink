"use client";
import { useActionState } from "react";
import type { FormState } from "@/app/actions";

/** サーバーアクションの結果(エラー)を表示するフォーム */
export function ActionForm({ action, children, className }: { action: (p: FormState, f: FormData) => Promise<FormState>; children: React.ReactNode; className?: string }) {
  const [state, run] = useActionState(action, undefined);
  return (
    <form action={run} className={className}>
      {children}
      {state?.error && <p role="alert" className="mt-2 rounded-md border border-accent p-2 text-sm text-accent">⚠ {state.error}</p>}
      {state?.ok && <p role="status" className="mt-2 rounded-md border border-silver p-2 text-sm">✔ {state.ok}</p>}
    </form>
  );
}
