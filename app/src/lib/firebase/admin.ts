import "server-only";
import { cert, getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

/** サーバー専用。秘密鍵はコードに書かず GOOGLE_APPLICATION_CREDENTIALS(ファイルパス)から読む。 */
function credential() {
  // Vercel等: FIREBASE_SERVICE_ACCOUNT_JSON(JSON文字列 or base64)。ローカル: GOOGLE_APPLICATION_CREDENTIALS(ファイル)
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) return applicationDefault();
  const json = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  return cert(JSON.parse(json));
}
export function adminApp() {
  return getApps()[0] ?? initializeApp({ credential: credential(), projectId: process.env.FIREBASE_PROJECT_ID });
}
let fs: Firestore | undefined;
export function firestore(): Firestore {
  if (!fs) { fs = getFirestore(adminApp()); fs.settings({ ignoreUndefinedProperties: true }); }
  return fs;
}
export const adminAuth = () => getAuth(adminApp());
export { cert };
