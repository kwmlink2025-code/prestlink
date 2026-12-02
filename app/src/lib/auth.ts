import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ALLOWED, COOKIE, verifyRole, authBackend, type Role } from "./session";
import { adminAuth } from "./firebase/admin";

export interface Session { role: Role; partnerId: string; customerId: string; uid?: string }
const TENANT = process.env.TENANT_ID ?? "demo";

/** 検証済みセッション。Firebase: セッションCookieを失効チェック付きで検証しカスタムクレームから取得。デモ: 署名Cookie。 */
export async function getSession(): Promise<Session | null> {
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return null;
  if (authBackend() === "firebase") {
    try {
      const c = await adminAuth().verifySessionCookie(v, true);
      if (c.tenantId !== TENANT || !["admin", "partner", "customer"].includes(c.role)) return null;
      // 管理者が他画面を閲覧する際は、デモ用の既定の提携先/取引先を使う
      return { role: c.role as Role, partnerId: c.partnerId ?? "B", customerId: c.customerId ?? "c1", uid: c.uid };
    } catch { return null; }
  }
  const role = await verifyRole(v);
  return role ? { role, partnerId: "B", customerId: "c1" } : null;
}
export async function currentRole() { return (await getSession())?.role ?? null; }
/** サーバー側の権限検証(layout/Server Action/APIで呼ぶ)。 */
export async function requireArea(area: Role) {
  const s = await getSession();
  if (!s || !ALLOWED[area].includes(s.role)) redirect(`/${area}/login`);
  return s.role;
}
export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/");
  return s;
}
