import { LoginCard } from "@/components/LoginCard";
export default async function Login(props: PageProps<"/partner/login">) {
  const { notice } = await props.searchParams;
  return <LoginCard role="partner" title="業務提携先ログイン" hint="招待された業務提携先の方専用です。" notice={typeof notice === "string" ? notice : undefined} />;
}
