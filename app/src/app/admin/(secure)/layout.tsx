import { Shell } from "@/components/Shell";
import { requireArea } from "@/lib/auth";
import { ADMIN_MENU } from "./menu";
export default async function L({ children }: { children: React.ReactNode }) {
  const viewer = await requireArea("admin");
  return <Shell area="admin" viewer={viewer} role="事業管理者" menu={ADMIN_MENU} nav={[
    { href: "/admin", label: "ホーム", icon: "⌂" }, { href: "/admin/orders", label: "受注", icon: "▤" },
    { href: "/admin/schedule", label: "予定", icon: "▦" }, { href: "/admin/more", label: "メニュー", icon: "☰" }]}>{children}</Shell>;
}
