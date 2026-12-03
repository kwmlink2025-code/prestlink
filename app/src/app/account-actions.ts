"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminAuth } from "@/lib/firebase/admin";
import { getSession, requireArea } from "@/lib/auth";
import { COOKIE, authBackend, type Role } from "@/lib/session";
import { TENANT, authErrorText, checkPassword, ID_RULE, sendResetMail, signIn, toLoginEmail } from "@/lib/accounts";
import type { FormState } from "./actions";

const AREAS: Role[] = ["admin", "partner", "customer"];
const areaOf = (f: FormData): Role => { const a = String(f.get("area")) as Role; return AREAS.includes(a) ? a : "admin"; };
const NOT_FIREBASE = { error: "デモログイン中は変更できません（Firebaseログイン時のみ利用できます）" };

/** 変更後は全端末のログインを無効にし、新しい情報でログインし直してもらう */
async function signOutEverywhere(uid: string, area: Role, msg: string): Promise<never> {
  await adminAuth().revokeRefreshTokens(uid).catch(() => {});
  (await cookies()).delete(COOKIE);
  redirect(`/${area}/login?notice=${msg}`);
}

/** 自分のパスワードを変更(現在のパスワードの確認が必要) */
export async function changeMyPassword(_p: FormState, f: FormData): Promise<FormState> {
  if (authBackend() !== "firebase") return NOT_FIREBASE;
  const s = await getSession();
  if (!s?.uid) return { error: "ログインし直してください" };
  const current = String(f.get("current") ?? ""), next = String(f.get("next") ?? ""), confirm = String(f.get("confirm") ?? "");
  const bad = checkPassword(next);
  if (bad) return { error: bad };
  if (next !== confirm) return { error: "新しいパスワード（確認）が一致しません" };
  const user = await adminAuth().getUser(s.uid);
  if (!user.email || !(await signIn(user.email, current))) return { error: "現在のパスワードが正しくありません" };
  try { await adminAuth().updateUser(s.uid, { password: next }); } catch (e) { return { error: authErrorText(e) }; }
  return signOutEverywhere(s.uid, areaOf(f), "password");
}

/** 自分のログインIDを変更(現在のパスワードの確認が必要) */
export async function changeMyId(_p: FormState, f: FormData): Promise<FormState> {
  if (authBackend() !== "firebase") return NOT_FIREBASE;
  const s = await getSession();
  if (!s?.uid) return { error: "ログインし直してください" };
  const email = toLoginEmail(String(f.get("newId") ?? ""));
  if (!email) return { error: ID_RULE };
  const user = await adminAuth().getUser(s.uid);
  if (user.email === email) return { error: "現在と同じIDです" };
  if (!user.email || !(await signIn(user.email, String(f.get("current") ?? "")))) return { error: "現在のパスワードが正しくありません" };
  try { await adminAuth().updateUser(s.uid, { email, emailVerified: false }); } catch (e) { return { error: authErrorText(e) }; }
  return signOutEverywhere(s.uid, areaOf(f), "id");
}

/** パスワードを忘れた場合: 再設定メールを送る。登録の有無は画面に出さない。 */
export async function requestReset(_p: FormState, f: FormData): Promise<FormState> {
  const email = toLoginEmail(String(f.get("email") ?? ""));
  if (!email) return { error: "IDまたはメールアドレスを入力してください" };
  if (authBackend() === "firebase") {
    try {
      const u = await adminAuth().getUserByEmail(email);
      if (u.customClaims?.tenantId === TENANT()) await sendResetMail(email);
    } catch { /* 未登録でも同じ表示にする */ }
  }
  return { ok: "登録済みのメールアドレスであれば、パスワード再設定用のメールを送りました。メールが届かない場合や、メールアドレスではないIDをお使いの場合は、管理者にパスワードの再設定を依頼してください。" };
}

/** 管理者: 利用者のパスワード/IDを再設定(忘れた場合の対応) */
export async function adminResetAccount(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  if (authBackend() !== "firebase") return NOT_FIREBASE;
  const me = await getSession();
  const uid = String(f.get("uid") ?? "");
  const target = await adminAuth().getUser(uid).catch(() => null);
  if (!target || target.customClaims?.tenantId !== TENANT()) return { error: "アカウントが見つかりません" };
  const password = String(f.get("password") ?? "");
  const newId = String(f.get("newId") ?? "").trim();
  const update: { password?: string; email?: string } = {};
  if (password) { const bad = checkPassword(password); if (bad) return { error: bad }; update.password = password; }
  if (newId) { const email = toLoginEmail(newId); if (!email) return { error: ID_RULE }; if (email !== target.email) update.email = email; }
  if (!update.password && !update.email) return { error: "新しいパスワードかIDのどちらかを入力してください" };
  try { await adminAuth().updateUser(uid, update); } catch (e) { return { error: authErrorText(e) }; }
  await adminAuth().revokeRefreshTokens(uid).catch(() => {});
  if (uid === me?.uid) return signOutEverywhere(uid, "admin", update.password ? "password" : "id");
  revalidatePath("/admin/users");
  return { ok: `${update.email ? "IDを変更" : ""}${update.email && update.password ? "し、" : ""}${update.password ? "パスワードを再設定" : ""}しました。新しい情報を本人にお伝えください（変更前のログインは無効になりました）。` };
}
