// 使い方: npm run seed:users  → デモ用アカウントを作成しカスタムクレーム(役割/テナント)を設定。
// 初回作成時のパスワードは .demo-credentials.local に保存(Git対象外)。既存ユーザーはクレームのみ更新。
process.loadEnvFile(".env.local");
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, writeFileSync } from "node:fs";
import { adminAuth } from "../src/lib/firebase/admin";

const tenantId = process.env.TENANT_ID ?? "demo";
const users = [
  { email: "admin@prestlink-demo.example", name: "管理者", claims: { role: "admin" } },
  { email: "partner-b@prestlink-demo.example", name: "提携先B", claims: { role: "partner", partnerId: "B" } },
  { email: "customer-aoki@prestlink-demo.example", name: "青木自動車", claims: { role: "customer", customerId: "c1" } },
];
const file = ".demo-credentials.local";
if (!existsSync(file)) writeFileSync(file, "# PrestLink デモアカウント(Git対象外)\n");
for (const u of users) {
  const auth = adminAuth();
  let rec = await auth.getUserByEmail(u.email).catch(() => null);
  if (!rec) {
    const password = randomBytes(9).toString("base64url");
    rec = await auth.createUser({ email: u.email, password, displayName: u.name, emailVerified: true });
    appendFileSync(file, `${u.email}  ${password}\n`);
    console.log("created", u.email);
  }
  await auth.setCustomUserClaims(rec.uid, { ...u.claims, tenantId });
  console.log("claims set", u.email);
}
