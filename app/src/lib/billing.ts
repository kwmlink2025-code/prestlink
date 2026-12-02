import type { Invoice, InvoiceLine, Order, Customer, Item } from "./domain";
import { jstDate, taxOf } from "./money";

/** 発行者情報。登録番号はテナント設定に移す予定(未確定: docs/21 Q13) */
export const ISSUER = { name: "KWM LINK デモ事業者", registrationNo: process.env.INVOICE_REGISTRATION_NO ?? "T0000000000000", note: "※登録番号は仮の値です(要設定)" };

/** 請求対象: 納品完了・未請求・締め日以前に納品 */
export function eligibleOrders(orders: Order[], customerId: string, cutoff: string): Order[] {
  return orders.filter((o) => o.customerId === customerId && o.status === "delivered" && !o.invoiced && o.deliveredAt && jstDate(o.deliveredAt) <= cutoff);
}
/** 税率ごとに集計して税額を1回だけ端数処理(適格請求書の要件) */
export function summarize(lines: InvoiceLine[], rounding: "floor" | "round" | "ceil" = "floor") {
  const m = new Map<number, number>();
  for (const l of lines) m.set(l.taxRate, (m.get(l.taxRate) ?? 0) + l.net);
  const byRate = [...m].sort((a, b) => b[0] - a[0]).map(([rate, net]) => ({ rate, net, tax: taxOf(net, rate, rounding) }));
  const net = byRate.reduce((s, r) => s + r.net, 0), tax = byRate.reduce((s, r) => s + r.tax, 0);
  return { byRate, net, tax, gross: net + tax };
}
export function linesFor(orders: Order[], items: Item[]): InvoiceLine[] {
  return orders.flatMap((o) => o.lines.map((l) => ({
    orderId: o.id, orderNo: o.no, deliveredOn: jstDate(o.deliveredAt!), taxRate: l.taxRate, net: l.unitPrice * l.qty,
    description: `${items.find((i) => i.id === l.itemId)?.name ?? l.itemId} ×${l.qty}${o.vehicle ? `（${o.vehicle}）` : ""}`,
  })));
}
/** 支払期限: 締め日の翌月末 */
export function dueDateOf(cutoff: string): string {
  const [y, m] = cutoff.split("-").map(Number);
  const d = new Date(Date.UTC(y, m + 1, 0)); // 翌月末
  return d.toISOString().slice(0, 10);
}
export const balanceOf = (inv: Pick<Invoice, "gross" | "paid">) => inv.gross - inv.paid;
export const paymentStatus = (inv: Pick<Invoice, "gross" | "paid" | "status">) =>
  inv.status !== "issued" ? "—" : inv.paid <= 0 ? "未入金" : inv.paid < inv.gross ? "一部入金" : inv.paid === inv.gross ? "入金済" : "過入金";

/** 入金の自動充当: 古い請求書から。余りは未充当(過入金)として残す。 */
export function allocate(amount: number, open: Pick<Invoice, "id" | "no" | "gross" | "paid" | "issuedAt">[]) {
  let rest = amount;
  const out: { invoiceId: string; invoiceNo?: string; amount: number }[] = [];
  for (const inv of [...open].sort((a, b) => (a.issuedAt ?? "").localeCompare(b.issuedAt ?? ""))) {
    const need = inv.gross - inv.paid;
    if (rest <= 0 || need <= 0) continue;
    const a = Math.min(rest, need);
    out.push({ invoiceId: inv.id, invoiceNo: inv.no, amount: a });
    rest -= a;
  }
  return { allocations: out, unallocated: rest };
}
export type { Customer };
