import type { Item } from "./domain";

export const CSV_HEADERS = ["コード", "種別", "名称", "定価", "標準販売価格", "仕入原価", "税率", "単位", "最低在庫", "適正在庫"] as const;

/** RFC4180風の簡易CSVパーサ(BOM・引用符・改行入り対応) */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cur = "", q = false;
  const t = text.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some((x) => x.trim() !== "")) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}
const int = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN);

/** 1商品の検証。エラー文言の配列(空なら正常) */
export function validateItem(i: Partial<Item>): string[] {
  const e: string[] = [];
  if (!i.code || !/^[A-Za-z0-9_-]{1,30}$/.test(i.code)) e.push("コードは英数字・ハイフン・アンダースコア30文字以内");
  if (!i.name || i.name.length > 100) e.push("名称は1〜100文字");
  if (i.kind !== "product" && i.kind !== "service") e.push("種別は「商品」または「施工」");
  for (const [k, label] of [["listPrice", "定価"], ["standardPrice", "標準販売価格"], ["cost", "仕入原価"]] as const) if (!Number.isInteger(i[k]) || (i[k] as number) < 0 || (i[k] as number) > 100_000_000) e.push(`${label}は0以上の整数`);
  if (i.taxRate !== 10 && i.taxRate !== 8 && i.taxRate !== 0) e.push("税率は10/8/0");
  if (!i.unit) e.push("単位は必須");
  if (i.kind === "product") for (const [k, label] of [["minStock", "最低在庫"], ["targetStock", "適正在庫"]] as const) if (i[k] != null && (!Number.isInteger(i[k]) || (i[k] as number) < 0)) e.push(`${label}は0以上の整数`);
  if (i.minStock != null && i.targetStock != null && i.targetStock < i.minStock) e.push("適正在庫は最低在庫以上");
  if (i.workMinutes != null && (!Number.isInteger(i.workMinutes) || i.workMinutes < 15 || i.workMinutes > 720)) e.push("作業時間は15〜720分の整数");
  if (i.partnerFee != null && (!Number.isInteger(i.partnerFee) || i.partnerFee < 0)) e.push("標準委託費は0以上の整数(円)");
  return e;
}
export interface ImportRow { line: number; item?: Item; errors: string[]; action: "create" | "update" | "unchanged" | "error"; changes: string[] }
const FIELDS: [keyof Item, string][] = [["name", "名称"], ["listPrice", "定価"], ["standardPrice", "標準販売価格"], ["cost", "仕入原価"], ["taxRate", "税率"], ["unit", "単位"], ["minStock", "最低在庫"], ["targetStock", "適正在庫"]];

/** CSV→プレビュー。反映前にエラー行・重複行・変更点を明示する。 */
export function previewItems(text: string, existing: Item[]): { rows: ImportRow[]; headerError?: string } {
  const all = parseCsv(text);
  if (all.length === 0) return { rows: [], headerError: "CSVが空です" };
  const head = all[0].map((h) => h.trim());
  const miss = CSV_HEADERS.slice(0, 8).filter((h) => !head.includes(h));
  if (miss.length) return { rows: [], headerError: `ヘッダーが不足: ${miss.join("、")}` };
  const col = (r: string[], h: string) => (r[head.indexOf(h)] ?? "").trim();
  const seen = new Set<string>(); const rows: ImportRow[] = [];
  all.slice(1).forEach((r, idx) => {
    const line = idx + 2;
    const kind = col(r, "種別") === "商品" ? "product" : col(r, "種別") === "施工" ? "service" : undefined;
    const code = col(r, "コード");
    const min = col(r, "最低在庫"), tgt = col(r, "適正在庫");
    const prev = existing.find((x) => x.code === code);
    const item = { id: prev?.id ?? `it_${code}`, code, kind, name: col(r, "名称"), listPrice: int(col(r, "定価")), standardPrice: int(col(r, "標準販売価格")), cost: int(col(r, "仕入原価")), taxRate: int(col(r, "税率")), unit: col(r, "単位"),
      minStock: min === "" ? undefined : int(min), targetStock: tgt === "" ? undefined : int(tgt), supplierId: prev?.supplierId, orderUnit: prev?.orderUnit, stdMaterials: prev?.stdMaterials, workMinutes: prev?.workMinutes, partnerFee: prev?.partnerFee } as Item;
    const errors = validateItem(item);
    if (seen.has(code)) errors.push("CSV内でコードが重複しています");
    if (prev && prev.kind !== kind) errors.push("既存商品の種別は変更できません");
    seen.add(code);
    if (errors.length) return rows.push({ line, item, errors, action: "error", changes: [] });
    if (!prev) return rows.push({ line, item, errors: [], action: "create", changes: ["新規登録"] });
    const changes = FIELDS.filter(([k]) => (prev[k] ?? null) !== (item[k] ?? null)).map(([k, l]) => `${l}: ${prev[k] ?? "—"} → ${item[k] ?? "—"}`);
    rows.push({ line, item, errors: [], action: changes.length ? "update" : "unchanged", changes });
  });
  return { rows };
}
