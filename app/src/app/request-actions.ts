"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { repo } from "@/lib/repo";
import { requireArea, requireSession, type Session } from "@/lib/auth";
import { resolvePrice } from "@/lib/pricing";
import { totals } from "@/lib/order";
import { yen } from "@/lib/money";
import { fmtYMD, nowMinJST, todayJST } from "@/lib/dates";
import { PROXY_CHANNELS, REQUEST_NOTICE, validateRequest, type AttachmentInput, type RequestMeta } from "@/lib/request";
import type { Channel } from "@/lib/domain";
import type { FormState } from "./actions";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** 画面の入力(FormData)を依頼内容にまとめる */
function parse(f: FormData) {
  const names = f.getAll("attName").map(String), datas = f.getAll("attData").map(String);
  const attachments: AttachmentInput[] = datas.map((dataUrl, n) => ({ name: names[n] ?? `添付${n + 1}`, dataUrl })).filter((a) => a.dataUrl);
  return {
    menuId: str(f, "itemId"), vehicle: str(f, "vehicle"), plate: str(f, "plate"), note: str(f, "note"), requesterName: str(f, "requesterName"),
    vin: str(f, "vin") || undefined, placeNote: str(f, "placeNote") || undefined, desiredDeadline: str(f, "desiredDeadline") || undefined,
    optionItemIds: f.getAll("optionIds").map(String), attachments,
    contactedAt: str(f, "contactedAt") ? `${str(f, "contactedAt")}:00+09:00` : undefined, sourceNote: str(f, "sourceNote") || undefined,
    branch: str(f, "branch"), mode: f.get("mode") === "consult" ? ("consult" as const) : ("book" as const),
    date: f.get("mode") === "consult" ? str(f, "consultDate") : str(f, "date"), start: str(f, "start"),
  };
}
type Parsed = ReturnType<typeof parse>;
const userId = (s: Session) => s.uid ?? `${s.role}-demo`;
const toMeta = (p: Parsed, channel: Channel, s: Session, name: string): RequestMeta => ({
  request: { requesterName: p.requesterName, vin: p.vin, placeNote: p.placeNote, desiredDeadline: p.desiredDeadline, optionItemIds: p.optionItemIds, contactedAt: p.contactedAt, sourceNote: p.sourceNote },
  attachments: p.attachments, channel, enteredBy: { role: s.role, userId: userId(s), name },
});

/** 共通の検証。日時は予約なら日付+開始時刻、相談なら希望日。 */
async function check(p: Parsed): Promise<string | null> {
  const services = (await repo.items("service")).map((x) => x.id);
  const e = validateRequest(p, { today: todayJST(), serviceIds: services });
  if (e) return e;
  if (p.mode === "consult" ? !DATE.test(p.date) || p.date < todayJST() : !DATE.test(p.date) || !/^\d{2}:\d{2}$/.test(p.start)) return p.mode === "consult" ? "希望日を選んでください" : "日付と開始時刻を選んでください";
  return null;
}

export interface Preview { rows: [string, string][]; lines: { name: string; price: string }[]; net: string; gross: string; notice: string; attachments: { name: string; dataUrl: string }[] }
export type PreviewState = { error?: string; preview?: Preview } | undefined;

/** 取引先: 確認画面用の一覧を作る(保存はしない)。価格はサーバーで解決。 */
export async function previewServiceRequest(_p: PreviewState, f: FormData): Promise<PreviewState> {
  await requireArea("customer");
  const s = await requireSession();
  const p = parse(f);
  const e = await check(p);
  if (e) return { error: e };
  const [items, rules, customers] = await Promise.all([repo.items("service"), repo.priceRules(), repo.customers()]);
  const c = customers.find((x) => x.id === s.customerId);
  if (!c || !c.branches.includes(p.branch)) return { error: "店舗が正しくありません" };
  const lines = [p.menuId, ...p.optionItemIds].map((id) => { const it = items.find((x) => x.id === id)!; const pr = resolvePrice(it, rules, { customerId: c.id, branchId: p.branch, date: p.date }); return { it, unit: pr.unitPrice }; });
  const t = totals({ lines: lines.map((l) => ({ itemId: l.it.id, qty: 1, deliveredQty: 0, unitPrice: l.unit, listPrice: l.it.listPrice, appliedRule: "", taxRate: l.it.taxRate })) });
  return { preview: {
    rows: [
      ["取引先・店舗", `${c.name} ${p.branch}`], ["依頼担当者", p.requesterName],
      ["車種", p.vehicle], ["登録番号", p.plate || "（未入力）"], ["車台番号", p.vin || "（未入力）"],
      [p.mode === "book" ? "施工予定日時" : "希望日（日時は相談）", p.mode === "book" ? `${fmtYMD(p.date)} ${p.start}〜` : fmtYMD(p.date)],
      ["施工場所", `${c.name} ${p.branch}${p.placeNote ? `（${p.placeNote}）` : ""}`], ["希望納期", p.desiredDeadline ? fmtYMD(p.desiredDeadline) : "（指定なし）"],
      ["特記事項", p.note || "（なし）"],
    ],
    lines: lines.map((l, n) => ({ name: `${n === 0 ? "" : "＋ "}${l.it.name}`, price: yen(l.unit) })),
    net: yen(t.net), gross: yen(t.gross), notice: REQUEST_NOTICE, attachments: p.attachments.map((a) => ({ name: a.name, dataUrl: a.dataUrl })),
  } };
}

/** 取引先: 依頼の確定。原本を保存し、予約なら提携先へ自動依頼する。 */
export async function submitServiceRequest(_p: FormState, f: FormData): Promise<FormState> {
  const role = await requireArea("customer");
  const s = await requireSession();
  const p = parse(f);
  const e = await check(p);
  if (e) return { error: e };
  const base = { customerId: s.customerId, branchName: p.branch, itemId: p.menuId, vehicle: p.vehicle, plate: p.plate, note: p.note };
  const meta = toMeta(p, role === "admin" ? "admin" : "app", s, p.requesterName); // 管理者が取引先画面から入力した場合は代理入力として区別する
  const res = p.mode === "consult"
    ? await repo.createServiceOrder({ ...base, date: p.date, meta })
    : await repo.bookService({ ...base, date: p.date, start: p.start, requestKey: str(f, "requestKey") || randomUUID(), today: todayJST(), nowMin: nowMinJST(), meta });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect("/customer/history?done=request");
}

/** 管理者: 電話・LINE・メール等で受けた依頼の代理入力。取引先の確認待ちになる。 */
export async function proxyServiceRequest(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("admin");
  const s = await requireSession();
  const [customerId, branch] = str(f, "target").split("|");
  const channel = str(f, "channel") as Channel;
  if (!PROXY_CHANNELS.includes(channel)) return { error: "受付方法を選んでください" };
  if (!customerId || !branch) return { error: "取引先と店舗を選んでください" };
  const p = parse(f); p.mode = "consult"; p.date = str(f, "consultDate"); p.branch = branch;
  if (!p.contactedAt) return { error: "依頼を受けた日時を入力してください" };
  if (!p.sourceNote) return { error: "受付内容のメモ(電話の要点やLINE・メールの内容)を入力してください" };
  const e = await check(p);
  if (e) return { error: e };
  const res = await repo.createServiceOrder({ customerId, branchName: branch, itemId: p.menuId, vehicle: p.vehicle, plate: p.plate, note: p.note, date: p.date, meta: toMeta(p, channel, s, "管理者") });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect(`/admin/orders/${res.value.id}?created=proxy`);
}

/** 取引先: 代理入力された依頼を確認(または相違を連絡)する。自社の依頼のみ。 */
export async function confirmProxyRequest(_p: FormState, f: FormData): Promise<FormState> {
  await requireArea("customer");
  const s = await requireSession();
  const res = f.get("res") === "disputed" ? "disputed" : "confirmed";
  const r = await repo.confirmRequest(str(f, "id"), s.customerId, res, userId(s), str(f, "note"));
  if (!r.ok) return { error: r.error };
  revalidatePath("/", "layout");
  return { ok: res === "confirmed" ? "確認しました。ありがとうございます" : "相違の内容を送信しました。担当者から連絡します" };
}
