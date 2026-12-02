import type { Customer, Order, Partner } from "./domain";
import { STATUS_LABEL } from "./domain";
import { findConflicts, type Slot } from "./schedule";
import type { CalEvent } from "@/components/Calendar";

/** 注文をカレンダー用の予定に変換する。hrefFor で役割ごとの遷移先を決める。 */
export function toEvents(orders: Order[], opts: { customers: Customer[]; partners?: Partner[]; hrefFor: (o: Order) => string; titleFor?: (o: Order) => string; hideCustomer?: boolean }): CalEvent[] {
  const dated = orders.filter((o) => o.date);
  const slots = new Map<string, Slot>();
  for (const o of dated) if (o.kind === "service" && o.partnerId && o.startTime && o.endTime && o.status !== "cancelled")
    slots.set(o.id, { assigneeId: o.partnerId, date: o.date!, start: o.startTime, end: o.endTime, status: o.assignment === "approved" ? "confirmed" : "tentative" });
  const cName = (id: string) => opts.customers.find((c) => c.id === id)?.name ?? "";
  return dated.map((o) => {
    const me = slots.get(o.id);
    const conflict = me ? findConflicts([...slots.values()].filter((s) => s !== me), { ...me, status: "confirmed" }).length > 0 : false;
    const svc = o.kind === "service";
    return {
      id: o.id, date: o.date!, start: o.startTime, end: o.endTime, href: opts.hrefFor(o), kind: o.kind,
      title: opts.titleFor?.(o) ?? (svc ? `${o.vehicle ?? "施工"}${opts.hideCustomer ? "" : ` ／ ${cName(o.customerId)}`}` : (opts.hideCustomer ? `${o.branchName}へ` : `${cName(o.customerId)} ${o.branchName}`)),
      sub: svc ? (o.place ?? o.branchName) : (o.deliveryMethod === "courier" ? "宅配便" : "自社配達"),
      statusLabel: STATUS_LABEL[o.status],
      tentative: svc ? o.assignment !== "approved" : o.status === "new",
      conflict, cancelled: o.status === "cancelled", done: o.status === "delivered",
      assigneeId: svc ? o.partnerId : undefined,
    };
  });
}
