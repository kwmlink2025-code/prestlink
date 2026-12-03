"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ALLOWED, COOKIE, signRole, authBackend, type Role } from "@/lib/session";
import { adminAuth } from "@/lib/firebase/admin";
import { getSession } from "@/lib/auth";
import { toLoginEmail } from "@/lib/accounts";
import type { FormState } from "./actions";

const HOME: Record<Role, string> = { admin: "/admin", partner: "/partner", customer: "/customer" };
export async function demoLogin(formData: FormData) {
  if (authBackend() === "firebase" || String(process.env.NODE_ENV) === "production") return; // 本番・Firebase時はデモログイン不可
  const role = String(formData.get("role")) as Role;
  if (!(role in HOME)) return;
  (await cookies()).set(COOKIE, await signRole(role), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 8 });
  redirect(HOME[role]);
}
const SESSION_MS = 8 * 60 * 60 * 1000;
/** Firebase Auth: メール+パスワード → IDトークン → 役割/テナントを検証 → セッションCookie */
export async function passwordLogin(_prev: FormState, formData: FormData): Promise<FormState> {
  const area = String(formData.get("area")) as Role;
  const email = toLoginEmail(String(formData.get("email") ?? "")) ?? ""; // 短いID(例: admin)も可
  const password = String(formData.get("password") ?? "");
  const GENERIC = { error: "IDまたはパスワードが正しくありません" };
  if (!(area in HOME) || !email || !password) return GENERIC;
  const key = process.env.FIREBASE_WEB_API_KEY;
  if (!key) return { error: "ログイン設定が未完了です（管理者に連絡してください）" };
  try {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${key}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    if (!r.ok) return GENERIC;
    const { idToken } = (await r.json()) as { idToken: string };
    const claims = await adminAuth().verifyIdToken(idToken);
    if (claims.tenantId !== (process.env.TENANT_ID ?? "demo") || !ALLOWED[area].includes(claims.role as Role)) return { error: "このURLからはログインできません" };
    const cookie = await adminAuth().createSessionCookie(idToken, { expiresIn: SESSION_MS });
    (await cookies()).set(COOKIE, cookie, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_MS / 1000 });
  } catch { return GENERIC; }
  redirect(HOME[area]);
}
export async function logout(formData: FormData) {
  const area = String(formData.get("area") ?? "admin");
  const s = await getSession();
  if (s?.uid) await adminAuth().revokeRefreshTokens(s.uid).catch(() => {});
  (await cookies()).delete(COOKIE);
  redirect(`/${area}/login`);
}
