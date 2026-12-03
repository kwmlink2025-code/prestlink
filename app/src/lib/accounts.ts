import "server-only";
import { adminAuth } from "./firebase/admin";
import { canReceiveMail, displayId, PASSWORD_MIN } from "./login-id";
import type { Role } from "./session";

export { ID_DOMAIN, PASSWORD_MIN, ID_RULE, toLoginEmail, displayId, canReceiveMail, checkPassword } from "./login-id";
export const TENANT = () => process.env.TENANT_ID ?? "demo";

/** Firebase Auth の REST API でパスワードを検証し、IDトークンを返す(失敗時 null) */
export async function signIn(email: string, password: string): Promise<string | null> {
  const key = process.env.FIREBASE_WEB_API_KEY;
  if (!key) throw new Error("FIREBASE_WEB_API_KEY 未設定");
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${key}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  if (!r.ok) return null;
  return ((await r.json()) as { idToken: string }).idToken;
}

/** パスワード再設定メールを Firebase から送る(送信先が実在するアドレスのときのみ)。結果は呼び出し側に返さない(登録有無を漏らさない)。 */
export async function sendResetMail(email: string): Promise<void> {
  const key = process.env.FIREBASE_WEB_API_KEY;
  if (!key || !canReceiveMail(email)) return;
  await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${key}`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-Firebase-Locale": "ja" }, body: JSON.stringify({ requestType: "PASSWORD_RESET", email }),
  }).catch(() => {});
}

export interface Account { uid: string; email: string; id: string; name: string; role: Role; partnerId?: string; customerId?: string; lastSignIn?: string; disabled: boolean }
/** このテナントのアカウント一覧(管理者用) */
export async function tenantAccounts(): Promise<Account[]> {
  const out: Account[] = [];
  let token: string | undefined;
  do {
    const page = await adminAuth().listUsers(1000, token);
    for (const u of page.users) {
      const c = u.customClaims ?? {};
      if (c.tenantId !== TENANT() || !["admin", "partner", "customer"].includes(c.role)) continue;
      out.push({ uid: u.uid, email: u.email ?? "", id: displayId(u.email), name: u.displayName ?? "", role: c.role, partnerId: c.partnerId, customerId: c.customerId, lastSignIn: u.metadata.lastSignInTime, disabled: u.disabled });
    }
    token = page.pageToken;
  } while (token);
  const order = { admin: 0, partner: 1, customer: 2 };
  return out.sort((a, b) => order[a.role] - order[b.role] || a.id.localeCompare(b.id));
}

/** Firebase のエラーを利用者向けの文に変換 */
export function authErrorText(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  if (code.includes("email-already-exists")) return "そのIDはすでに使われています";
  if (code.includes("invalid-password")) return `パスワードは${PASSWORD_MIN}文字以上にしてください`;
  if (code.includes("invalid-email")) return "IDの形式が正しくありません";
  if (code.includes("user-not-found")) return "アカウントが見つかりません";
  return "変更できませんでした。時間をおいてもう一度お試しください";
}
