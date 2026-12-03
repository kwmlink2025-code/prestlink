import { adminAuth } from "@/lib/firebase/admin";
import { getSession } from "@/lib/auth";
import { authBackend, type Role } from "@/lib/session";
import { displayId, canReceiveMail, PASSWORD_MIN, ID_RULE } from "@/lib/accounts";
import { changeMyId, changeMyPassword } from "@/app/account-actions";
import { Card, Section, PageHeader, Notice, Row, input } from "./ui";
import { ActionForm } from "./ActionForm";
import { ConfirmSubmit } from "./ConfirmSubmit";

/** 自分のアカウント(ログインID・パスワード)の確認と変更 */
export async function AccountPanel({ area }: { area: Role }) {
  const s = await getSession();
  const firebase = authBackend() === "firebase";
  const user = firebase && s?.uid ? await adminAuth().getUser(s.uid).catch(() => null) : null;
  const pw = (name: string, label: string, auto: string) => <label className="grid grid-cols-1 gap-1 text-sm">{label}<input name={name} type="password" autoComplete={auto} required className={input} /></label>;
  return (
    <>
      <PageHeader title="アカウント" desc="ログインIDとパスワードの確認・変更です。変更すると、すべての端末でログインし直しになります。" />
      {!firebase && <Notice tone="warn">いまはデモログイン中のため変更できません。Firebaseログイン（AUTH_BACKEND=firebase）のときに使えます。</Notice>}
      {user && (
        <Card className="mb-6 grid grid-cols-1 gap-1 text-sm">
          <Row k="ログインID" v={<b>{displayId(user.email)}</b>} />
          <Row k="名前" v={user.displayName ?? "—"} />
          <Row k="パスワードを忘れたとき" v={user.email && canReceiveMail(user.email) ? "ログイン画面から再設定メールを受け取れます" : "管理者に再設定を依頼してください"} />
        </Card>
      )}
      <Section title="パスワードを変更する" desc={`${PASSWORD_MIN}文字以上。他のサービスと同じパスワードは使わないでください`}>
        <Card>
          <ActionForm action={changeMyPassword} className="grid grid-cols-1 gap-3">
            <input type="hidden" name="area" value={area} />
            {pw("current", "現在のパスワード", "current-password")}
            {pw("next", "新しいパスワード", "new-password")}
            {pw("confirm", "新しいパスワード（確認のためもう一度）", "new-password")}
            <ConfirmSubmit full confirm={{ title: "パスワードを変更しますか？", points: ["新しいパスワードに変更します", "すべての端末でログアウトされ、新しいパスワードでログインし直します"], ok: "変更する" }}>パスワードを変更する</ConfirmSubmit>
          </ActionForm>
        </Card>
      </Section>
      <Section title="ログインIDを変更する" desc={ID_RULE}>
        <Card>
          <ActionForm action={changeMyId} className="grid grid-cols-1 gap-3">
            <input type="hidden" name="area" value={area} />
            <label className="grid grid-cols-1 gap-1 text-sm">新しいID（例: aoki または aoki@example.co.jp）<input name="newId" type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} required className={input} /></label>
            {pw("current", "現在のパスワード", "current-password")}
            <ConfirmSubmit full tone="ghost" confirm={{ title: "ログインIDを変更しますか？", points: ["次回から新しいIDでログインします", "すべての端末でログアウトされます", "メールアドレス以外のIDにすると、パスワードを忘れたときは管理者による再設定になります"], ok: "変更する" }}>ログインIDを変更する</ConfirmSubmit>
          </ActionForm>
        </Card>
      </Section>
    </>
  );
}
