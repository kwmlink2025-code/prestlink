// ログインIDとパスワードの規則(画面・サーバー・スクリプト・テストで共通。秘密情報は扱わない)
/**
 * ログインID。Firebase Auth はメールアドレス形式が必須のため、
 * 「@」を含まない短いID(例: admin)は内部的に `ID@id.prestlink.example` として保存する。
 * `.example` は実在しない予約ドメインなので、このIDにはメールが届かない(リセットは管理者が行う)。
 */
export const ID_DOMAIN = "id.prestlink.example";
const ID_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN = 6; // Firebase Auth の最低文字数

/** 入力されたID/メールアドレスを内部のメールアドレスに変換。不正な形式は null。 */
export function toLoginEmail(input: string): string | null {
  const v = input.trim().toLowerCase();
  if (!v) return null;
  if (v.includes("@")) return EMAIL_RE.test(v) ? v : null;
  return ID_RE.test(v) ? `${v}@${ID_DOMAIN}` : null;
}
/** 画面表示用のID(短いIDならIDだけ、それ以外はメールアドレス) */
export const displayId = (email?: string) => (email?.endsWith(`@${ID_DOMAIN}`) ? email.slice(0, -ID_DOMAIN.length - 1) : email ?? "");
/** メールが届く(=自分でリセットできる)アドレスか */
export const canReceiveMail = (email: string) => !/\.example$/i.test(email.split("@")[1] ?? "");

export function checkPassword(pw: string): string | null {
  if (pw.length < PASSWORD_MIN) return `パスワードは${PASSWORD_MIN}文字以上にしてください`;
  if (pw.length > 128) return "パスワードが長すぎます";
  return null;
}
export const ID_RULE = "IDは半角英小文字・数字・記号(. _ -)で3〜32文字。メールアドレスも使えます";

