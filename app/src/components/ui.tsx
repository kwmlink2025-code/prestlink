import type { WorkStatus } from "@/lib/domain";
import { STATUS_LABEL } from "@/lib/domain";

const TONE: Partial<Record<WorkStatus, string>> = {
  new: "border-accent text-accent", pending_approval: "border-accent text-accent", awaiting_receipt: "border-silver text-silver",
  confirmed: "border-silver text-silver", delivered: "border-line text-muted", cancelled: "border-line text-muted",
};
const ICON: Partial<Record<WorkStatus, string>> = { new: "●", pending_approval: "⏳", confirmed: "✔", awaiting_receipt: "✍", delivered: "✔", cancelled: "✕" };
export function StatusBadge({ s }: { s: WorkStatus }) {
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${TONE[s] ?? "border-line text-muted"}`}><span aria-hidden>{ICON[s] ?? "○"}</span>{STATUS_LABEL[s]}</span>;
}
export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-line bg-surface p-4 ${className}`}>{children}</div>;
}
export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mb-6"><h2 className="mb-2 text-sm font-semibold text-silver">{title}</h2><div className="grid gap-2">{children}</div></section>;
}
export const btn = "inline-flex min-h-12 items-center justify-center rounded-lg px-4 font-semibold disabled:opacity-50";
export const btnPrimary = `${btn} bg-accent text-white`;
export const btnGhost = `${btn} border border-line text-fg bg-surface2`;
export const input = "min-h-12 w-full rounded-lg border border-line bg-surface2 px-3 text-fg";
