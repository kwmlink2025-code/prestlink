import { renderToBuffer } from "@react-pdf/renderer";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/repo";
import { StatementPDF } from "@/lib/pdf/StatementPDF";

export const runtime = "nodejs";

export async function GET(_req: Request, ctx: RouteContext<"/api/statements/[id]/pdf">) {
  const { id } = await ctx.params;
  const s = await getSession();
  if (!s || (s.role !== "admin" && s.role !== "partner")) return new Response("Unauthorized", { status: 401 });
  const st = await repo.statement(id);
  if (!st) return new Response("Not found", { status: 404 });
  // 提携先は自分の発行済み/支払済みの明細書のみ(他の提携先の委託費は見えない)
  if (s.role === "partner" && (st.partnerId !== s.partnerId || (st.status !== "issued" && st.status !== "paid"))) return new Response("Not found", { status: 404 });
  const buf = await renderToBuffer(<StatementPDF s={st} />);
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${st.no ?? st.id}.pdf"`, "Cache-Control": "private, no-store" } });
}
