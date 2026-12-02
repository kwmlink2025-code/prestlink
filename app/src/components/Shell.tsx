"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { logout } from "@/app/session-actions";

export interface NavItem { href: string; label: string; icon: string }
export function Shell({ title, role, nav, area, viewer, children }: { title: string; role: string; nav: NavItem[]; area: string; viewer: string; children: React.ReactNode }) {
  const path = usePathname();
  const isActive = (h: string) => (h === nav[0].href ? path === h : path.startsWith(h));
  const link = (n: NavItem, cls: string) => (
    <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined}
      className={`${cls} ${isActive(n.href) ? "text-fg" : "text-muted"}`}>
      <span aria-hidden className="text-lg">{n.icon}</span><span>{n.label}</span>
    </Link>
  );
  return (
    <div className="min-h-dvh md:flex">
      <aside className="hidden md:flex w-56 shrink-0 flex-col gap-1 border-r border-line bg-surface p-4">
        <Link href={`/${area}`} className="mb-4 text-xl font-bold tracking-wide">Prest<span className="text-accent">Link</span></Link>
        <div className="mb-2 text-xs text-muted">{role}</div>
        {nav.map((n) => link(n, "flex min-h-11 items-center gap-3 rounded-lg px-3 hover:bg-surface2 aria-[current=page]:bg-surface2 aria-[current=page]:border-l-2 aria-[current=page]:border-accent"))}
      </aside>
      <div className="flex-1 pb-24 md:pb-8">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-bg/95 px-4 py-3 backdrop-blur">
          <h1 className="text-lg font-semibold">{title}</h1>
          <div className="flex items-center gap-2 text-xs text-muted"><span>{role}</span><form action={logout}><input type="hidden" name="area" value={area} /><button className="min-h-9 rounded-md border border-line px-2">ログアウト</button></form></div>
        </header>
        <main className="mx-auto max-w-5xl p-4">{viewer === "admin" && area !== "admin" && <div role="status" className="mb-3 rounded-md border border-silver p-2 text-sm">管理者として閲覧中（<Link href="/admin" className="underline">管理画面へ戻る</Link>）</div>}<Suspense fallback={<p className="text-muted" role="status">読み込み中…</p>}>{children}</Suspense></main>
      </div>
      <nav className="safe-b fixed inset-x-0 bottom-0 z-20 grid border-t border-line bg-surface md:hidden" style={{ gridTemplateColumns: `repeat(${nav.length},1fr)` }}>
        {nav.map((n) => link(n, "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] aria-[current=page]:border-t-2 aria-[current=page]:border-accent"))}
      </nav>
    </div>
  );
}
