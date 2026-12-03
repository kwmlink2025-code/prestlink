import { Shell } from "@/components/Shell";
import { requireArea, requireSession } from "@/lib/auth";
import { repo } from "@/lib/repo";
export default async function L({ children }: { children: React.ReactNode }) {
  const viewer = await requireArea("partner");
  const pid = (await requireSession()).partnerId;
  const me = (await repo.partners()).find((p) => p.id === pid);
  const nav = [
    { href: "/partner", label: "ホーム", icon: "⌂", desc: "今日の作業と、やること" },
    { href: "/partner/schedule", label: "予定", icon: "▦", desc: "担当する作業のカレンダー" },
    { href: "/partner/requests", label: "作業依頼", icon: "✉", desc: "依頼への回答、作業の開始・報告" },
    { href: "/partner/results", label: "実績・支払", icon: "¥", desc: "委託費・支払明細書・納品書" },
  ];
  return <Shell area="partner" viewer={viewer} role={`業務提携先 ${me?.name ?? pid}`} nav={nav} menu={[{ title: "メニュー", items: nav }, { title: "その他", items: [{ href: "/partner/shifts", label: "シフト", icon: "🕘", desc: "受付できる日時の登録" }, { href: "/partner/account", label: "アカウント", icon: "👤", desc: "ログインID・パスワードの変更" }] }]}>{children}</Shell>;
}
