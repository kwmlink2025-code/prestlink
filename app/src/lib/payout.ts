import type { Payable, Statement, StatementItem, Partner } from "./domain";
import { taxOf } from "./money";

/** 支払対象: 確定済み・未精算・締め日以前に納品 */
export const eligiblePayables = (all: Payable[], partnerId: string, cutoff: string, claimed: Set<string>) =>
  all.filter((p) => p.partnerId === partnerId && p.status === "confirmed" && !claimed.has(p.orderId) && p.deliveredOn <= cutoff);

/** 委託費は税抜で合意。適格請求書発行事業者(課税)のみ消費税10%を上乗せ、非登録は上乗せなし(想定: docs/21 Q14)。 */
export function summarizeStatement(items: StatementItem[], registered: boolean) {
  const net = items.reduce((s, i) => s + i.amountNet, 0);
  const tax = registered ? taxOf(net, 10) : 0;
  return { net, tax, total: net + tax };
}
const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
/** 振込用データ(汎用CSV)。銀行ごとの取込形式(全銀等)は取引銀行の確認後に対応。 */
export function payoutCsv(rows: { st: Statement; partner: Partner | undefined }[], payDate: string): string {
  const head = ["支払先", "銀行名", "支店名", "預金種別", "口座番号", "口座名義", "振込金額", "振込日", "摘要"];
  const lines = rows.map(({ st, partner }) => {
    const a = partner?.account;
    return [st.partnerName, a?.bank ?? "（未登録）", a?.branch ?? "", a?.type ?? "", a?.number ?? "", a?.holder ?? "", st.total, payDate, `委託費 ${st.no ?? ""}`].map(q).join(",");
  });
  return "﻿" + [head.map(q).join(","), ...lines].join("\r\n");
}
