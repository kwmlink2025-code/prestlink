import { LoginCard } from "@/components/LoginCard";
export default async function Login(props: PageProps<"/admin/login">) {
  const { notice } = await props.searchParams;
  return <LoginCard role="admin" title="管理者ログイン" hint="事業管理者専用です。全画面を確認できます。" notice={typeof notice === "string" ? notice : undefined} />;
}
