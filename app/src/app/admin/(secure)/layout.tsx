import { Shell } from "@/components/Shell";
import { requireArea } from "@/lib/auth";
export default async function L({ children }: { children: React.ReactNode }) {
  const viewer = await requireArea("admin");
  return <Shell area="admin" viewer={viewer} title="PrestLink" role="事業管理者" nav={[
    { href: "/admin", label: "ホーム", icon: "⌂" }, { href: "/admin/orders", label: "受注", icon: "▤" },
    { href: "/admin/schedule", label: "予定", icon: "▦" }, { href: "/admin/more", label: "その他", icon: "☰" }]}>{children}</Shell>;
}
