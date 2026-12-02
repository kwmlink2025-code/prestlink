import { renderToBuffer } from "@react-pdf/renderer";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/repo";
import { DeliveryNote } from "@/lib/pdf/DeliveryNote";

export const runtime = "nodejs";

export async function GET(req: Request, ctx: RouteContext<"/api/documents/[id]/pdf">) {
  const { id } = await ctx.params;
  const sess = await getSession();
  const role = sess?.role;
  if (!sess || !role) return new Response("Unauthorized", { status: 401 });
  const doc = await repo.doc(id);
  if (!doc) return new Response("Not found", { status: 404 });
  // 認可: 管理者=全て / 取引先=自社分のみ / 提携先=自分の担当案件のみ
  if (role === "customer" && doc.customerId !== sess.customerId) return new Response("Not found", { status: 404 });
  if (role === "partner") {
    const o = await repo.order(doc.orderId);
    if (o?.partnerId !== sess.partnerId) return new Response("Not found", { status: 404 });
  }
  const v = Number(new URL(req.url).searchParams.get("v")) || doc.versions.length;
  const ver = doc.versions.find((x) => x.version === v);
  if (!ver) return new Response("Not found", { status: 404 });
  const buf = await renderToBuffer(<DeliveryNote s={ver.snapshot} version={ver.version} />);
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${doc.no}-v${ver.version}.pdf"`, "Cache-Control": "private, no-store" } });
}
