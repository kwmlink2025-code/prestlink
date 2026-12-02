import { renderToBuffer } from "@react-pdf/renderer";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/repo";
import { InvoicePDF } from "@/lib/pdf/InvoicePDF";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: RouteContext<"/api/invoices/[id]/pdf">) {
  const { id } = await ctx.params;
  const s = await getSession();
  if (!s || (s.role !== "admin" && s.role !== "customer")) return new Response("Unauthorized", { status: 401 });
  const inv = await repo.invoice(id);
  if (!inv) return new Response("Not found", { status: 404 });
  // 取引先は自社の確定済み請求書のみ。下書き・他社分は存在しない扱い
  if (s.role === "customer" && (inv.customerId !== s.customerId || inv.status !== "issued")) return new Response("Not found", { status: 404 });
  const buf = await renderToBuffer(<InvoicePDF inv={inv} />);
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${inv.no ?? inv.id}.pdf"`, "Cache-Control": "private, no-store" } });
}
