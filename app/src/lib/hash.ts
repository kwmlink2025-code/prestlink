import { createHash } from "node:crypto";
import type { OrderLine } from "./domain";
/** 明細の内容ハッシュ。サイン後に明細が変わると不一致になり、サインを流用できない。 */
export function linesHash(lines: OrderLine[]): string {
  const norm = lines.map((l) => [l.itemId, l.qty, l.unitPrice, l.taxRate]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return createHash("sha256").update(JSON.stringify(norm)).digest("hex").slice(0, 16);
}
