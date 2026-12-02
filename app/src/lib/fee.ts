import { roundYen } from "./money";
export type FeeRule =
  | { type: "fixed"; amount: number }
  | { type: "ratio"; pct: number }; // 売上(税抜・値引後)に対する割合
/** 委託費(税抜)。Q3: 割合は税抜・値引き後を基準。 */
export function partnerFee(rule: FeeRule, netSalesAfterDiscount: number): number {
  return rule.type === "fixed" ? rule.amount : roundYen((netSalesAfterDiscount * rule.pct) / 100, "floor");
}
/** 複数人施工: 個別指定があればそれを、なければ均等割(端数は先頭に加算)。合計は必ず total と一致。 */
export function splitFee(total: number, n: number, custom?: number[]): number[] {
  if (custom) {
    if (custom.length !== n || custom.reduce((a, b) => a + b, 0) !== total) throw new Error("分配の合計が一致しません");
    return custom;
  }
  const base = Math.floor(total / n);
  const out = Array(n).fill(base);
  out[0] += total - base * n;
  return out;
}
