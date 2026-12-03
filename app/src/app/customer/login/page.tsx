import { LoginCard } from "@/components/LoginCard";
export default async function Login(props: PageProps<"/customer/login">) {
  const { notice } = await props.searchParams;
  return <LoginCard role="customer" title="取引先ログイン" hint="ご契約の取引先様専用です。施工依頼・商品注文ができます。" notice={typeof notice === "string" ? notice : undefined} />;
}
