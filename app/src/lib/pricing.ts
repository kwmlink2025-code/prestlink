import type { Item, PriceRule, PriceScope } from "./domain";
import { roundYen, type Rounding } from "./money";

// 優先順位(小さいほど優先): 案件別 > 店舗 > 法人 > グループ > 標準
const PRIORITY: Record<PriceScope, number> = { order: 1, branch: 2, customer: 3, group: 4, standard: 5 };

export interface PriceContext {
  branchId?: string;
  customerId?: string;
  groupIds?: string[];
  orderId?: string;
  date: string; // YYYY-MM-DD
  rounding?: Rounding;
}
export interface PriceResult { unitPrice: number; ruleId: string; label: string }

function active(r: PriceRule, date: string) {
  return (!r.validFrom || r.validFrom <= date) && (!r.validTo || date <= r.validTo);
}
function scopeMatches(r: PriceRule, c: PriceContext) {
  switch (r.scope) {
    case "order": return r.scopeId === c.orderId;
    case "branch": return r.scopeId === c.branchId;
    case "customer": return r.scopeId === c.customerId;
    case "group": return !!c.groupIds?.includes(r.scopeId ?? "");
    default: return true;
  }
}
export function applyMethod(item: Item, r: PriceRule, rounding: Rounding = "floor"): number {
  switch (r.method) {
    case "ratio_of_list": return roundYen((item.listPrice * r.value) / 100, rounding);
    case "discount_rate": return roundYen((item.listPrice * (100 - r.value)) / 100, rounding);
    case "discount_amount": return Math.max(0, item.listPrice - r.value);
    case "fixed": return r.value;
    case "cost_ratio": return roundYen((item.cost * r.value) / 100, rounding);
  }
}
/** 価格解決の唯一の入口。サーバー側で呼び、結果を注文にスナップショット保存する。 */
export function resolvePrice(item: Item, rules: PriceRule[], ctx: PriceContext): PriceResult {
  const cands = rules
    .filter((r) => r.targetId === item.id && active(r, ctx.date) && scopeMatches(r, ctx))
    .sort((a, b) => PRIORITY[a.scope] - PRIORITY[b.scope] || (b.validFrom ?? "").localeCompare(a.validFrom ?? ""));
  const hit = cands[0];
  if (!hit) return { unitPrice: item.standardPrice, ruleId: "standard", label: "標準販売価格" };
  return { unitPrice: applyMethod(item, hit, ctx.rounding), ruleId: hit.id, label: `${hit.scope}:${hit.method}` };
}
