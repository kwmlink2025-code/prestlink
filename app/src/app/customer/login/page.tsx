import { connection } from "next/server";
import { LoginCard } from "@/components/LoginCard";
import { AdBanner } from "@/components/AdBanner";
export default async function Login(props: PageProps<"/customer/login">) {
  await connection(); // バナーは表示のたびに取得
  const { notice } = await props.searchParams;
  return <LoginCard role="customer" banner={<AdBanner placement="customer_login" />} title="取引先ログイン" hint="ご契約の取引先様専用です。施工依頼・商品注文ができます。" notice={typeof notice === "string" ? notice : undefined} />;
}
