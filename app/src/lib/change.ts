import type { ChangePatch, ChangeRequest, ChangeStatus, EnteredBy, FieldChange, Order } from "./domain";
import { toMin } from "./dates";

export const CHANGE_LABEL: Record<ChangeStatus, string> = { pending: "⏳ 承認待ち", approved: "✔ 承認済み", rejected: "✕ 却下", withdrawn: "↩ 取り消し" };
/** 変更を申請できる状態。施工が始まった後・納品後・キャンセル後は変更できない。 */
export const CHANGEABLE: Order["status"][] = ["new", "reviewing", "scheduling", "requested", "pending_approval", "confirmed"];
export const canChange = (o: Order) => CHANGEABLE.includes(o.status);

/** 相手方の承認が必要な項目(初期値)。設定化は P6。 */
export const APPROVAL_KEYS = new Set(["vehicle", "placeNote", "date", "startTime"]);
const needsApprovalKey = (key: string) => APPROVAL_KEYS.has(key) || key.startsWith("qty:") || key.startsWith("price:");

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const TEXT: [keyof ChangePatch, string, number, boolean][] = [
  ["vehicle", "車種", 40, true], ["plate", "登録番号", 30, false], ["vin", "車台番号", 30, false], ["requesterName", "依頼担当者名", 40, true],
  ["placeNote", "施工場所の補足", 100, false], ["note", "特記事項", 500, false],
];
const FIX_MIN = 15;

export type Plan = { error: string } | { changes: FieldChange[]; needsApproval: boolean };

/** 現在の受注と変更内容を比べ、差分を作る。検証もここで行う(画面・サーバー共通)。 */
export function planChange(o: Order, patch: ChangePatch, reason: string, ctx: { today: string; role: EnteredBy["role"]; nameOf: (itemId: string) => string }): Plan {
  if (!canChange(o)) return { error: "施工開始後・納品済み・キャンセル済みの案件は、画面から変更できません" };
  if (o.changePending) return { error: "承認待ちの変更申請があります。先にその申請を処理してください" };
  if (!reason.trim() || reason.length > 200) return { error: "変更の理由を200文字以内で入力してください" };
  const out: FieldChange[] = [];
  const add = (key: string, label: string, before: string, after: string) => { if (before !== after) out.push({ key, label, before: before || "（なし）", after: after || "（なし）", approval: needsApprovalKey(key) }); };
  const needReq = (label: string) => (o.request ? null : `${label}は、依頼の記録がある受注だけ変更できます`);
  const cur: Record<string, string> = {
    vehicle: o.vehicle ?? "", plate: o.plate ?? "", vin: o.request?.vin ?? "", requesterName: o.request?.requesterName ?? "", placeNote: o.request?.placeNote ?? "", note: o.note ?? "",
    desiredDeadline: o.request?.desiredDeadline ?? "",
  };
  for (const [k, label, max, required] of TEXT) {
    const v = patch[k] as string | undefined;
    if (v === undefined) continue;
    const t = v.trim();
    if (o.kind === "product" && ["vehicle", "plate", "vin", "placeNote"].includes(k)) return { error: `${label}は施工依頼だけ変更できます` };
    if (["vin", "requesterName", "placeNote"].includes(k)) { const e = needReq(label); if (e) return { error: e }; }
    if (required && !t) return { error: `${label}を入力してください` };
    if (t.length > max) return { error: `${label}は${max}文字以内で入力してください` };
    if (k === "vin" && t && !/^[A-Za-z0-9-]{4,30}$/.test(t)) return { error: "車台番号は英数字とハイフンの4〜30文字で入力してください" };
    add(k, label, cur[k], t);
  }
  if (patch.desiredDeadline !== undefined) {
    const e = needReq("希望納期"); if (e) return { error: e };
    const t = patch.desiredDeadline.trim();
    if (t && (!DATE.test(t) || t < ctx.today)) return { error: "希望納期は今日以降の日付にしてください" };
    add("desiredDeadline", "希望納期", cur.desiredDeadline, t);
  }
  if (patch.date !== undefined) {
    if (!DATE.test(patch.date) || patch.date < ctx.today) return { error: "日付は今日以降を選んでください" };
    add("date", o.kind === "service" ? "施工日" : "納品希望日", o.date ?? "", patch.date);
  }
  if (patch.startTime !== undefined) {
    if (!o.startTime) return { error: "日時が未定の依頼では、開始時刻を変更できません。日程調整で決めてください" };
    if (!TIME.test(patch.startTime) || toMin(patch.startTime) % FIX_MIN !== 0) return { error: `開始時刻は${FIX_MIN}分単位で入力してください` };
    add("startTime", "開始時刻", o.startTime, patch.startTime);
  }
  for (const l of patch.lines ?? []) {
    const line = o.lines.find((x) => x.itemId === l.itemId);
    if (!line) return { error: "明細が見つかりません" };
    const nm = ctx.nameOf(l.itemId);
    if (l.qty !== undefined) {
      if (o.kind !== "product") return { error: "施工の数量は変更できません" };
      if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > 9999) return { error: "数量は1〜9999の整数で入力してください" };
      if (l.qty < line.deliveredQty) return { error: "納品済みの数量より少なくできません" };
      add(`qty:${l.itemId}`, `${nm} 数量`, String(line.qty), String(l.qty));
    }
    if (l.unitPrice !== undefined) {
      if (ctx.role !== "admin") return { error: "請求金額(単価)は管理者だけが変更できます" };
      if (!Number.isInteger(l.unitPrice) || l.unitPrice < 0 || l.unitPrice > 10_000_000) return { error: "単価は0〜10,000,000円の整数で入力してください" };
      add(`price:${l.itemId}`, `${nm} 単価(税抜)`, String(line.unitPrice), String(l.unitPrice));
    }
  }
  if (out.length === 0) return { error: "変更されている項目がありません" };
  return { changes: out, needsApproval: out.some((c) => c.approval) };
}

/** 変更を受注へ反映する(渡された受注を直接書き換える)。日時を変えたとき、確定済みの担当は外して日程調整に戻す。 */
export function applyChange(o: Order, cr: Pick<ChangeRequest, "patch">): void {
  const p = cr.patch;
  if (p.vehicle !== undefined) o.vehicle = p.vehicle.trim();
  if (p.plate !== undefined) o.plate = p.plate.trim();
  if (p.note !== undefined) o.note = p.note.trim() || undefined;
  if (o.request) {
    const r = { ...o.request };
    if (p.vin !== undefined) r.vin = p.vin.trim() || undefined;
    if (p.requesterName !== undefined) r.requesterName = p.requesterName.trim();
    if (p.placeNote !== undefined) r.placeNote = p.placeNote.trim() || undefined;
    if (p.desiredDeadline !== undefined) r.desiredDeadline = p.desiredDeadline.trim() || undefined;
    o.request = JSON.parse(JSON.stringify(r)); // undefined を除く
  }
  const oldStart = o.startTime, oldEnd = o.endTime;
  let moved = false;
  if (p.date !== undefined && p.date !== o.date) { o.date = p.date; moved = true; }
  if (p.startTime !== undefined && p.startTime !== o.startTime) {
    const dur = oldStart && oldEnd ? toMin(oldEnd) - toMin(oldStart) : 0;
    o.startTime = p.startTime;
    if (dur > 0) { const e = toMin(p.startTime) + dur; o.endTime = `${String(Math.floor(e / 60)).padStart(2, "0")}:${String(e % 60).padStart(2, "0")}`; }
    moved = true;
  }
  for (const l of p.lines ?? []) {
    const line = o.lines.find((x) => x.itemId === l.itemId);
    if (!line) continue;
    if (l.qty !== undefined) line.qty = l.qty;
    if (l.unitPrice !== undefined) { line.unitPrice = l.unitPrice; line.appliedRule = "change"; }
  }
  if (moved && o.kind === "service" && o.partnerId) {
    // 日時が変わったら、提携先の承認は無効。日程調整からやり直す(シフト・他の予定との整合を取り直すため)
    delete o.partnerId; delete o.endTime; o.assignment = "none"; o.status = "scheduling";
  }
  o.revision = (o.revision ?? 0) + 1;
}

export type Decision = "approve" | "reject" | "withdraw";
/** 承認・却下は申請者の相手方(取引先の申請なら管理者、管理者の申請なら取引先)。取り消しは申請者だけ。 */
export function checkDecision(cr: ChangeRequest, o: Order, by: EnteredBy, d: Decision, note?: string): string | null {
  if (cr.status !== "pending") return "この申請はすでに処理されています";
  if (d === "withdraw") { if (by.role !== cr.requestedBy.role) return "取り消せるのは申請した側だけです"; return null; }
  if (by.role === cr.requestedBy.role || by.role === "partner") return "この申請は、相手方だけが承認・却下できます";
  if (d === "reject" && !note?.trim()) return "却下する理由を入力してください";
  if (d === "approve") {
    if ((o.revision ?? 0) !== cr.baseRevision) return "申請のあとに受注が変更されました。お手数ですが、却下して申請し直してください";
    if (!canChange(o)) return "施工が始まった、または終了した案件のため、承認できません";
  }
  return null;
}
