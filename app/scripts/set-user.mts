// 使い方(ターミナルで app フォルダから):
//   npm run user:set -- <現在のIDまたはメール> --password <新しいパスワード> [--id <新しいID>]
//   例: npm run user:set -- admin@prestlink-demo.example --id admin --password demo1234
// 指定したアカウントのパスワード/IDを変更し、.demo-credentials.local を書き換える(Git対象外)。
process.loadEnvFile(".env.local");
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { adminAuth } from "../src/lib/firebase/admin";
import { toLoginEmail, displayId, checkPassword, ID_RULE } from "../src/lib/accounts";

const args = process.argv.slice(2);
const opt = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const who = args[0] && !args[0].startsWith("--") ? args[0] : undefined;
const password = opt("--password"), newId = opt("--id");
if (!who || (!password && !newId)) { console.error("使い方: npm run user:set -- <現在のIDまたはメール> --password <新しいパスワード> [--id <新しいID>]"); process.exit(1); }

const email = toLoginEmail(who);
if (!email) { console.error("現在のIDの形式が正しくありません"); process.exit(1); }
const user = await adminAuth().getUserByEmail(email).catch(() => null);
if (!user) { console.error(`アカウントが見つかりません: ${who}`); process.exit(1); }
const update: { password?: string; email?: string } = {};
if (password) { const bad = checkPassword(password); if (bad) { console.error(bad); process.exit(1); } update.password = password; }
if (newId) { const e = toLoginEmail(newId); if (!e) { console.error(ID_RULE); process.exit(1); } update.email = e; }
await adminAuth().updateUser(user.uid, update);
await adminAuth().revokeRefreshTokens(user.uid); // 変更前のログインを無効化
const finalEmail = update.email ?? email;
console.log(`変更しました: ID ${displayId(finalEmail)}${password ? " / パスワードを更新" : ""}`);

// .demo-credentials.local を更新(旧メールの行を置き換え)
const file = ".demo-credentials.local";
const lines = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter((l) => l !== "") : ["# PrestLink デモアカウント(Git対象外)"];
const idx = lines.findIndex((l) => !l.startsWith("#") && toLoginEmail(l.split(/\s+/)[0]) === email);
const old = idx >= 0 ? lines[idx].split(/\s+/)[1] ?? "" : "";
const line = `${displayId(finalEmail)}  ${password ?? old}`;
if (idx >= 0) lines[idx] = line; else lines.push(line);
writeFileSync(file, lines.join("\n") + "\n");
console.log(`${file} を更新しました`);
