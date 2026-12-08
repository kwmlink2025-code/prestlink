import { createHash } from "node:crypto";
import type { Attachment, Channel, Customer, EnteredBy, Item, Order, OrderOriginal, PriceRule, RequestInfo } from "./domain";

export const CHANNEL_LABEL: Record<Channel, string> = {
  app: "取引先入力", admin: "管理者代理入力", phone: "電話受付", line: "LINE受付", mail: "メール受付", fax: "FAX受付", other: "その他受付",
};
/** 管理者が代理入力で選べる受付方法 */
export const PROXY_CHANNELS: Channel[] = ["phone", "line", "mail", "fax", "admin", "other"];
export const CONFIRM_LABEL = { pending: "⏳ 取引先 未確認", confirmed: "✔ 取引先 確認済み", disputed: "⚠ 取引先から相違の連絡" } as const;
export const REQUEST_NOTICE = "入力された依頼内容は、施工手配および納品書・請求書の作成に使用されます。送信前に内容をご確認ください。";
export const MAX_ATTACH = 3;
export const MAX_ATTACH_CHARS = 400_000;
export const MAX_OPTIONS = 5;

export interface AttachmentInput { name: string; dataUrl: string }
export interface RequestInput {
  menuId: string; vehicle: string; plate?: string; note?: string; requesterName: string; vin?: string; placeNote?: string; desiredDeadline?: string;
  optionItemIds: string[]; attachments: AttachmentInput[]; contactedAt?: string; sourceNote?: string;
}
/** 保存時に付ける依頼の記録(リポジトリへ渡す) */
export interface RequestMeta { request: RequestInfo; attachments?: AttachmentInput[]; channel: Channel; enteredBy: EnteredBy; receivedAt?: string }

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/** 依頼内容の検証(サーバー側で必ず実行)。問題があれば文言を返す。 */
export function validateRequest(i: RequestInput, ctx: { today: string; serviceIds: string[] }): string | null {
  if (!ctx.serviceIds.includes(i.menuId)) return "施工メニューを選んでください";
  if (!i.vehicle.trim() || i.vehicle.length > 40) return "車種は1〜40文字で入力してください";
  if ((i.plate?.length ?? 0) > 30) return "登録番号は30文字以内で入力してください";
  if ((i.note?.length ?? 0) > 500) return "特記事項は500文字以内で入力してください";
  if (!i.requesterName.trim() || i.requesterName.length > 40) return "依頼担当者名は1〜40文字で入力してください";
  if (i.vin && !/^[A-Za-z0-9-]{4,30}$/.test(i.vin)) return "車台番号は英数字とハイフンの4〜30文字で入力してください";
  if ((i.placeNote?.length ?? 0) > 100) return "施工場所の補足は100文字以内で入力してください";
  if (i.desiredDeadline && (!DATE.test(i.desiredDeadline) || i.desiredDeadline < ctx.today)) return "希望納期は今日以降の日付にしてください";
  if ((i.sourceNote?.length ?? 0) > 2000) return "受付内容のメモは2000文字以内で入力してください";
  if (i.contactedAt && Number.isNaN(Date.parse(i.contactedAt))) return "依頼を受けた日時が不正です";
  if (i.optionItemIds.length > MAX_OPTIONS || new Set(i.optionItemIds).size !== i.optionItemIds.length) return `追加オプションは重複なく${MAX_OPTIONS}件までです`;
  if (i.optionItemIds.some((id) => id === i.menuId || !ctx.serviceIds.includes(id))) return "追加オプションが不正です";
  if (i.attachments.length > MAX_ATTACH) return `添付は${MAX_ATTACH}枚までです`;
  for (const a of i.attachments) {
    if (!a.name.trim() || a.name.length > 60) return "添付のファイル名が不正です";
    if (!IMG.test(a.dataUrl) || a.dataUrl.length > MAX_ATTACH_CHARS) return "添付は画像(JPEG・PNG)で、大きすぎないものにしてください";
  }
  return null;
}

/** キーを並べ替えて JSON にする(Firestoreを通ってもハッシュが変わらないように) */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v) ?? "null";
}
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const attachmentHash = (dataUrl: string) => sha256(dataUrl).slice(0, 32);

/** 原本の内容ハッシュ(hash 自身は除く) */
export function originalHash(o: Omit<OrderOriginal, "hash"> | OrderOriginal): string {
  const { hash: _h, ...rest } = o as OrderOriginal; void _h;
  return sha256(canonical(rest));
}
/** 保存後に内容が書き換わっていないか */
export const verifyOriginal = (o: OrderOriginal) => o.hash === originalHash(o);

/** 確定時点の受注・取引先・商品・価格ルールから原本を組み立てる。後でマスターが変わっても、この内容は変わらない。 */
export function buildOriginal(a: {
  order: Order; customer: Customer; items: Item[]; rules: PriceRule[]; menuId: string; meta: RequestMeta; attachments: Attachment[];
}): OrderOriginal {
  const { order: o, customer: c, meta } = a;
  const itemIds = o.lines.map((l) => l.itemId);
  const base: Omit<OrderOriginal, "hash"> = {
    orderId: o.id, no: o.no, version: 1, receivedAt: o.receivedAt!, channel: meta.channel, enteredBy: meta.enteredBy,
    requester: { name: meta.request.requesterName },
    customer: { id: c.id, code: c.code, name: c.name, closingDay: c.closingDay, showAmountsOnNote: c.showAmountsOnNote },
    branchName: o.branchName,
    input: {
      menuId: a.menuId, optionItemIds: meta.request.optionItemIds, vehicle: o.vehicle, plate: o.plate, vin: meta.request.vin,
      place: o.place, placeNote: meta.request.placeNote, date: o.date, startTime: o.startTime, mode: o.startTime ? "book" : "consult",
      desiredDeadline: meta.request.desiredDeadline, note: o.note, contactedAt: meta.request.contactedAt, sourceNote: meta.request.sourceNote,
    },
    lines: o.lines,
    master: {
      items: a.items.filter((i) => itemIds.includes(i.id)).map((i) => ({ id: i.id, code: i.code, name: i.name, kind: i.kind, unit: i.unit, listPrice: i.listPrice, taxRate: i.taxRate, workMinutes: i.workMinutes })),
      // この取引先・店舗に当てはまる価格ルールだけを残す(他社向けの価格は含めない)
      rules: a.rules.filter((r) => itemIds.includes(r.targetId) && (!r.scopeId || r.scopeId === c.id || c.branches.includes(r.scopeId))),
    },
    attachments: a.attachments.map((x) => ({ id: x.id, name: x.name, hash: x.hash })),
  };
  const clean = JSON.parse(JSON.stringify(base)) as Omit<OrderOriginal, "hash">; // undefined を除く
  return { ...clean, hash: originalHash(clean) };
}

/** 依頼の記録を持たない過去の受注は「移行前」と表示する */
export const hasRecord = (o: Order) => !!o.receivedAt;
