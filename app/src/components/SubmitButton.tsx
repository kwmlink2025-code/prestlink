"use client";
import { useFormStatus } from "react-dom";
/** 送信中は無効化(二重タップ防止) */
export function SubmitButton({ children, className, pendingText = "送信中…", ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return <button {...rest} disabled={pending || rest.disabled} className={className}>{pending ? pendingText : children}</button>;
}
