import { getSession } from "@/lib/auth";
import { repo } from "@/lib/repo";
import { CSV_HEADERS } from "@/lib/catalog";

export const runtime = "nodejs";
const q = (v: string | number | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/** 現在のマスターをCSV出力(管理者のみ)。同じ形式で再取り込みできる。 */
export async function GET() {
  const s = await getSession();
  if (!s || s.role !== "admin") return new Response("Unauthorized", { status: 401 });
  const items = await repo.items();
  const rows = items.map((i) => [i.code, i.kind === "product" ? "商品" : "施工", i.name, i.listPrice, i.standardPrice, i.cost, i.taxRate, i.unit, i.minStock, i.targetStock].map(q).join(","));
  return new Response("﻿" + [CSV_HEADERS.map(q).join(","), ...rows].join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="items.csv"', "Cache-Control": "private, no-store" } });
}
