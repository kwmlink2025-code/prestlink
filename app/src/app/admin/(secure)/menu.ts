import type { MenuGroup } from "@/components/Shell";
/** 管理者メニュー(PCのサイドバーと「メニュー」画面で共通) */
export const ADMIN_MENU: MenuGroup[] = [
  { title: "毎日の業務", items: [
    { href: "/admin", label: "ホーム", icon: "⌂", desc: "要対応・本日の予定・指標" },
    { href: "/admin/orders", label: "受注・依頼", icon: "▤", desc: "施工依頼と商品注文の一覧・処理" },
    { href: "/admin/schedule", label: "予定カレンダー", icon: "▦", desc: "施工・納品・商談の予定を月/週/日で確認・追加" },
    { href: "/admin/shifts", label: "シフト管理", icon: "🕘", desc: "提携先の受付可能な時間（予約枠のもと）" },
  ] },
  { title: "お金", items: [
    { href: "/admin/billing", label: "請求・入金", icon: "¥", desc: "請求書の作成・確定、入金の消込、売掛金" },
    { href: "/admin/payouts", label: "委託費の支払", icon: "⇄", desc: "提携先への支払明細書・振込用CSV" },
  ] },
  { title: "在庫・仕入", items: [
    { href: "/admin/inventory", label: "在庫・棚卸", icon: "📦", desc: "在庫数、入庫、棚卸、入出庫の履歴" },
    { href: "/admin/purchasing", label: "仕入・発注", icon: "🚚", desc: "発注候補、発注書の承認、入荷" },
    { href: "/admin/products", label: "商品マスター", icon: "🏷", desc: "商品・施工メニューの登録、CSV取込" },
  ] },
  { title: "その他", items: [
    { href: "/admin/more", label: "メニュー・設定", icon: "☰", desc: "全メニュー、取引先別価格、他画面の確認" },
    { href: "/admin/banners", label: "バナー・広告", icon: "📣", desc: "取引先の画面に出すお知らせ・広告" },
    { href: "/admin/settings", label: "予約の設定", icon: "⚙", desc: "予約の受付期間・移動時間・自動依頼" },
    { href: "/admin/users", label: "アカウント管理", icon: "👥", desc: "利用者のパスワード・IDの再設定" },
    { href: "/admin/account", label: "自分のアカウント", icon: "👤", desc: "自分のログインID・パスワードの変更" },
  ] },
];
