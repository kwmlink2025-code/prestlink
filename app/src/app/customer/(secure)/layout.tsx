import { Shell } from "@/components/Shell";
import { requireArea, requireSession } from "@/lib/auth";
import { repo } from "@/lib/repo";
export default async function L({ children }: { children: React.ReactNode }) {
  const viewer = await requireArea("customer");
  const cid = (await requireSession()).customerId;
  const me = (await repo.customers()).find((c) => c.id === cid);
  const nav = [
    { href: "/customer", label: "ホーム", icon: "⌂", desc: "進行中の案件とお知らせ" },
    { href: "/customer/request", label: "施工依頼", icon: "🔧", desc: "コーティング施工を依頼" },
    { href: "/customer/products", label: "商品注文", icon: "🛒", desc: "御社価格で商品を注文" },
    { href: "/customer/history", label: "履歴・予定", icon: "☰", desc: "進捗・カレンダー・請求書・納品書" },
  ];
  return <Shell area="customer" viewer={viewer} role={`取引先 ${me?.name ?? ""}`} nav={nav} menu={[{ title: "メニュー", items: nav }, { title: "その他", items: [{ href: "/customer/account", label: "アカウント", icon: "👤", desc: "ログインID・パスワードの変更" }] }]}>{children}</Shell>;
}
