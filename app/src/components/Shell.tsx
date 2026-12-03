"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { logout } from "@/app/session-actions";
import { SettingsButton } from "./SettingsButton";

export interface NavItem { href: string; label: string; icon: string; desc?: string }
export interface MenuGroup { title: string; items: NavItem[] }

/**
 * 役割別の画面枠。
 * スマホ: 下部ナビ(よく使う画面)。PC: 左のサイドバー(全メニューをグループ表示)。
 * ヘッダーには今いる画面名・表示設定・ログアウト。
 */
export function Shell({ role, nav, menu, area, viewer, children }: { role: string; nav: NavItem[]; menu: MenuGroup[]; area: string; viewer: string; children: React.ReactNode }) {
  const path = usePathname();
  const all = [...nav, ...menu.flatMap((g) => g.items)];
  const match = (h: string) => (h === `/${area}` ? path === h : path === h || path.startsWith(`${h}/`));
  const current = all.filter((n) => match(n.href)).sort((a, b) => b.href.length - a.href.length)[0];
  // 下部ナビに無い画面を開いているときは「メニュー」を選択中にする
  const navActive = (h: string) => (current && nav.some((n) => n.href === current.href) ? current.href === h : h === nav[nav.length - 1].href && path !== `/${area}`);
  return (
    <div className="min-h-dvh md:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r border-line bg-surface p-3 md:flex">
        <Link href={`/${area}`} className="mb-1 px-2 text-xl font-bold tracking-wide">Prest<span className="text-accent">Link</span></Link>
        <div className="mb-3 px-2 text-xs text-muted">{role}</div>
        {menu.map((g) => (
          <div key={g.title} className="mb-3">
            <div className="mb-1 px-2 text-[11px] font-semibold text-muted">{g.title}</div>
            {g.items.map((n) => {
              const on = current?.href === n.href;
              return (
                <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm hover:bg-surface2 ${on ? "border-l-2 border-accent bg-surface2 font-semibold text-fg" : "text-muted"}`}>
                  <span aria-hidden className="w-5 text-center text-base">{n.icon}</span><span>{n.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </aside>
      <div className="min-w-0 flex-1 pb-24 md:pb-8">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-bg/95 px-4 py-2 backdrop-blur">
          <div className="min-w-0">
            <div className="text-[11px] text-muted md:hidden">Prest<span className="text-accent">Link</span> ・ {role}</div>
            <h1 className="truncate text-lg font-semibold">{current?.label ?? "PrestLink"}</h1>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link href={`/${area}/account`} aria-label="アカウント（ID・パスワード）" className="flex min-h-10 items-center gap-1 rounded-md border border-line px-2 text-xs"><span aria-hidden>👤</span><span className="hidden sm:inline">アカウント</span></Link>
            <SettingsButton />
            <form action={logout}><input type="hidden" name="area" value={area} /><button className="min-h-10 rounded-md border border-line px-2 text-xs">ログアウト</button></form>
          </div>
        </header>
        <main className="mx-auto max-w-6xl p-4">
          {viewer === "admin" && area !== "admin" && <div role="status" className="mb-3 rounded-md border border-silver p-2 text-sm">管理者として閲覧中（<Link href="/admin" className="underline">管理画面へ戻る</Link>）</div>}
          <Suspense fallback={<p className="text-muted" role="status">読み込み中…</p>}>{children}</Suspense>
        </main>
      </div>
      <nav aria-label="メインメニュー" className="safe-b fixed inset-x-0 bottom-0 z-20 grid border-t border-line bg-surface md:hidden" style={{ gridTemplateColumns: `repeat(${nav.length},1fr)` }}>
        {nav.map((n) => {
          const on = navActive(n.href);
          return (
            <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${on ? "border-t-2 border-accent font-semibold text-fg" : "text-muted"}`}>
              <span aria-hidden className="text-lg leading-none">{n.icon}</span><span>{n.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
