import type { Order } from "./domain";
import { taxOf } from "./money";
/** 金額合計(税率ごとに税額を集計して端数処理=インボイス要件に沿う) */
export function totals(o: Pick<Order, "lines">) {
  const byRate = new Map<number, number>();
  for (const l of o.lines) byRate.set(l.taxRate, (byRate.get(l.taxRate) ?? 0) + l.unitPrice * l.qty);
  let net = 0, tax = 0;
  for (const [rate, n] of byRate) { net += n; tax += taxOf(n, rate); }
  return { net, tax, gross: net + tax };
}
