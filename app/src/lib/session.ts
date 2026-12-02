// デモ用セッション(署名付きCookie)。本番は Firebase Auth + カスタムクレーム(docs/24)に置換する。
export type Role = "admin" | "partner" | "customer";
export const COOKIE = "pl_session";
const secret = () => process.env.AUTH_DEMO_SECRET ?? "dev-only-demo-secret-change-me";

async function hmac(data: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return Buffer.from(sig).toString("base64url");
}
export async function signRole(role: Role) { return `${role}.${await hmac(role)}`; }
export async function verifyRole(v?: string): Promise<Role | null> {
  if (!v) return null;
  const [role, sig] = v.split(".");
  if (!["admin", "partner", "customer"].includes(role)) return null;
  return sig === (await hmac(role)) ? (role as Role) : null;
}
/** 各エリアに入れる役割。管理者は全画面を閲覧可。 */
export const ALLOWED: Record<Role, Role[]> = { admin: ["admin"], partner: ["partner", "admin"], customer: ["customer", "admin"] };

export const authBackend = () => (process.env.AUTH_BACKEND === "firebase" ? "firebase" : "demo");
