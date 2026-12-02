import type { PurchaseOrder, StockRow } from "./domain";

/** 1回の発注金額の上限(安全装置)。設定化予定。 */
export const ORDER_LIMIT_YEN = 500_000;
export const MAX_QTY = 9999;

export interface Candidate { itemId: string; name: string; unit: string; supplierId?: string; available: number; onOrder: number; min: number; target: number; suggest: number; unitCost: number }

/** 未入荷の発注残(下書きは含めない=発注済みのみ) */
export const onOrderQty = (open: PurchaseOrder[], itemId: string) =>
  open.filter((p) => p.status === "ordered" || p.status === "partial").flatMap((p) => p.lines).filter((l) => l.itemId === itemId).reduce((s, l) => s + Math.max(0, l.qty - l.received), 0);

/**
 * 発注候補: (販売可能在庫 + 発注残) が最低在庫を下回る商品のみ。
 * 単に現在庫<最低在庫では判定しない=発注済みの重複発注を防ぐ。数量は適正在庫まで、発注単位に切り上げ。
 */
export function candidates(stock: StockRow[], pos: PurchaseOrder[]): Candidate[] {
  return stock.flatMap((s) => {
    const min = s.item.minStock ?? 0, target = Math.max(s.item.targetStock ?? min * 2, min), unit = Math.max(1, s.item.orderUnit ?? 1);
    const onOrder = onOrderQty(pos, s.item.id), projected = s.available + onOrder;
    if (min <= 0 || projected >= min) return [];
    const suggest = Math.min(MAX_QTY, Math.ceil((target - projected) / unit) * unit);
    return [{ itemId: s.item.id, name: s.item.name, unit: s.item.unit, supplierId: s.item.supplierId, available: s.available, onOrder, min, target, suggest, unitCost: s.item.cost }];
  });
}
