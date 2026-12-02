import { getSession } from "@/lib/auth";
import { repo } from "@/lib/repo";
import { payoutCsv } from "@/lib/payout";
import { jstDate } from "@/lib/money";

export const runtime = "nodejs";

/** 振込用データ(管理者のみ)。発行済み(未払い)の明細書をまとめて出力。 */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s || s.role !== "admin") return new Response("Unauthorized", { status: 401 });
  const date = new URL(req.url).searchParams.get("date") ?? jstDate(new Date().toISOString());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return new Response("Bad date", { status: 400 });
  const [sts, partners] = await Promise.all([repo.statements(), repo.partners()]);
  const rows = sts.filter((x) => x.status === "issued").map((st) => ({ st, partner: partners.find((p) => p.id === st.partnerId) }));
  return new Response(payoutCsv(rows, date), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="payout-${date}.csv"`, "Cache-Control": "private, no-store" } });
}
