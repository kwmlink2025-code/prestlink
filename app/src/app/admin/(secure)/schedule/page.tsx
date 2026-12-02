import { connection } from "next/server";
import { repo } from "@/lib/repo";
import { Card, Section } from "@/components/ui";
import { findConflicts, type Slot } from "@/lib/schedule";

export default async function Schedule() {
  await connection(); // 実行時データ(デモのインメモリDB/現在日付)
  const orders = (await repo.orders({ kind: "service" })).filter((o) => o.date && o.startTime && o.partnerId);
  const slots: Slot[] = orders.map((o) => ({ assigneeId: o.partnerId!, date: o.date!, start: o.startTime!, end: o.endTime!, status: o.assignment === "approved" ? "confirmed" : "tentative" }));
  const days = [...new Set(orders.map((o) => o.date!))].sort();
  return (
    <>
      {days.map((d) => (
        <Section key={d} title={d}>
          {orders.filter((o) => o.date === d).map((o) => {
            const me = slots[orders.indexOf(o)];
            const conflict = findConflicts(slots.filter((s) => s !== me), me).length > 0;
            return (
              <Card key={o.id} className={conflict ? "border-accent" : ""}>
                <div className="font-semibold">{o.startTime}–{o.endTime} ／ 担当 {o.partnerId}</div>
                <div className="text-sm text-muted">{o.vehicle} ・ {o.place}</div>
                <div className="text-xs">{me.status === "confirmed" ? "✔ 確定" : "⏳ 仮予定"}{conflict && " ・ ⚠ 時間重複/移動時間不足"}</div>
              </Card>
            );
          })}
        </Section>
      ))}
    </>
  );
}
