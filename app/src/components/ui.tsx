import Link from "next/link";
import type { WorkStatus } from "@/lib/domain";
import { STATUS_LABEL } from "@/lib/domain";

// 状態は色だけでなく必ず文字とアイコンを併用する
const TONE: Partial<Record<WorkStatus, string>> = {
  new: "border-accent text-accent", pending_approval: "border-accent text-accent", awaiting_receipt: "border-silver text-silver",
  confirmed: "border-silver text-silver", in_progress: "border-silver text-silver", delivered: "border-line text-muted", cancelled: "border-line text-muted",
};
const ICON: Partial<Record<WorkStatus, string>> = { new: "●", pending_approval: "⏳", scheduling: "📅", confirmed: "✔", in_progress: "▶", awaiting_receipt: "✍", delivered: "✔", cancelled: "✕" };
export function StatusBadge({ s }: { s: WorkStatus }) {
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${TONE[s] ?? "border-line text-muted"}`}><span aria-hidden>{ICON[s] ?? "○"}</span>{STATUS_LABEL[s]}</span>;
}
/** 汎用の状態ラベル(請求書・発注書など) */
export function Pill({ children, alert }: { children: React.ReactNode; alert?: boolean }) {
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${alert ? "border-accent text-accent" : "border-line text-silver"}`}>{children}</span>;
}

export function Card({ children, className = "", id }: { children: React.ReactNode; className?: string; id?: string }) {
  return <div id={id} className={`rounded-xl border border-line bg-surface p-[var(--pad)] ${className}`}>{children}</div>;
}

/** 画面の見出し。今いる場所と、この画面でできることを示す。 */
export function PageHeader({ title, desc, back, children }: { title: string; desc?: string; back?: { href: string; label: string }; children?: React.ReactNode }) {
  return (
    <div className="mb-4">
      {back && <Link href={back.href} className="mb-2 inline-flex min-h-10 items-center gap-1 text-sm text-silver"><span aria-hidden>‹</span>{back.label}</Link>}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">{title}</h2>
          {desc && <p className="mt-0.5 text-sm text-muted">{desc}</p>}
        </div>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
    </div>
  );
}

export function Section({ title, desc, more, children }: { title: string; desc?: string; more?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <div className="mb-2 flex items-end justify-between gap-2">
        <div><h3 className="text-sm font-semibold text-silver">{title}</h3>{desc && <p className="text-xs text-muted">{desc}</p>}</div>
        {more && <Link href={more.href} className="flex min-h-10 shrink-0 items-center text-sm text-silver underline-offset-4 hover:underline">{more.label} ›</Link>}
      </div>
      <div className="grid grid-cols-1 gap-2">{children}</div>
    </section>
  );
}

/** ダッシュボードの数値タイル。押すと該当ページへ移動する。 */
export function StatTile({ href, icon, label, value, sub, alert }: { href: string; icon: string; label: string; value: React.ReactNode; sub?: string; alert?: boolean }) {
  return (
    <Link href={href} className={`group flex min-h-24 flex-col justify-between rounded-xl border bg-surface p-[var(--pad)] transition hover:bg-surface2 focus-visible:outline-2 focus-visible:outline-silver ${alert ? "border-accent" : "border-line"}`}>
      <div className="flex items-start justify-between gap-1 text-xs text-muted">
        <span className="flex items-center gap-1"><span aria-hidden className="text-base">{icon}</span>{label}</span>
        {alert ? <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold text-white">要対応</span> : <span aria-hidden className="text-muted group-hover:text-fg">›</span>}
      </div>
      <div className="text-2xl font-bold leading-tight">{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </Link>
  );
}

/** 説明付きのリンクカード(メニュー・次にやること) */
export function LinkCard({ href, icon, title, desc, badge, alert, external }: { href: string; icon?: string; title: string; desc?: string; badge?: string; alert?: boolean; external?: boolean }) {
  const body = (
    <div className={`flex min-h-16 items-center gap-3 rounded-xl border bg-surface p-[var(--pad)] transition hover:bg-surface2 ${alert ? "border-accent" : "border-line"}`}>
      {icon && <span aria-hidden className="text-2xl">{icon}</span>}
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{title}</div>
        {desc && <div className="text-sm text-muted">{desc}</div>}
      </div>
      {badge && <Pill alert={alert}>{alert && <span aria-hidden>⚠</span>}{badge}</Pill>}
      <span aria-hidden className="text-xl text-muted">›</span>
    </div>
  );
  return external ? <a href={href} target="_blank" rel="noopener">{body}</a> : <Link href={href}>{body}</Link>;
}

/** 絞り込みタブ(URLのクエリで切り替える) */
export function FilterTabs({ items, label }: { items: { href: string; label: string; count?: number; active: boolean }[]; label: string }) {
  return (
    <nav aria-label={label} className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1 pb-1">
      {items.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.active ? "page" : undefined}
          className={`flex min-h-11 shrink-0 items-center gap-1 rounded-full border px-4 text-sm ${t.active ? "border-silver bg-surface2 font-semibold text-fg" : "border-line text-muted"}`}>
          {t.active && <span aria-hidden>✔</span>}{t.label}{t.count != null && <span className="text-xs text-muted">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** お知らせ・注意書き */
export function Notice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" }) {
  return <div role={tone === "warn" ? "alert" : "note"} className={`mb-4 flex gap-2 rounded-lg border p-3 text-sm ${tone === "warn" ? "border-accent" : "border-line bg-surface"}`}><span aria-hidden>{tone === "warn" ? "⚠" : "ℹ"}</span><div>{children}</div></div>;
}

/** 金額・項目の行 */
export function Row({ k, v, strong }: { k: React.ReactNode; v: React.ReactNode; strong?: boolean }) {
  return <div className={`flex justify-between gap-2 ${strong ? "font-bold" : ""}`}><span className={strong ? "" : "text-muted"}>{k}</span><span className="text-right">{v}</span></div>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <Card className="text-center text-sm text-muted">{children}</Card>;
}

export const btn = "inline-flex min-h-12 items-center justify-center gap-1 rounded-lg px-4 font-semibold disabled:opacity-50";
export const btnPrimary = `${btn} bg-accent text-white`;
export const btnGhost = `${btn} border border-line text-fg bg-surface2`;
export const btnDanger = `${btn} border border-accent text-accent bg-transparent`;
export const input = "min-h-12 w-full rounded-lg border border-line bg-surface2 px-3 text-fg";
