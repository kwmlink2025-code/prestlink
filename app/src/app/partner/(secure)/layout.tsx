import { Shell } from "@/components/Shell";
import { requireArea } from "@/lib/auth";
export default async function L({ children }: { children: React.ReactNode }) {
  const viewer = await requireArea("partner");
  return <Shell area="partner" viewer={viewer} title="PrestLink" role="業務提携先 B" nav={[
    { href: "/partner", label: "ホーム", icon: "⌂" }, { href: "/partner/requests", label: "作業依頼", icon: "✉" }, { href: "/partner/results", label: "実績", icon: "☰" }]}>{children}</Shell>;
}
