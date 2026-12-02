import { Shell } from "@/components/Shell";
import { requireArea } from "@/lib/auth";
export default async function L({ children }: { children: React.ReactNode }) {
  const viewer = await requireArea("customer");
  return <Shell area="customer" viewer={viewer} title="PrestLink" role="受注先 青木自動車" nav={[
    { href: "/customer", label: "ホーム", icon: "⌂" }, { href: "/customer/request", label: "施工依頼", icon: "🔧" },
    { href: "/customer/products", label: "商品注文", icon: "🛒" }, { href: "/customer/history", label: "履歴", icon: "☰" }]}>{children}</Shell>;
}
