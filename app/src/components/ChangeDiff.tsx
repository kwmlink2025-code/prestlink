import type { FieldChange } from "@/lib/domain";

/** 変更前・変更後の比較表。承認が要る項目には印をつける(色だけに頼らない)。 */
export function ChangeDiff({ changes }: { changes: FieldChange[] }) {
  const fmt = (c: FieldChange, v: string) => (c.key.startsWith("price:") && /^\d+$/.test(v) ? `${Number(v).toLocaleString("ja-JP")}円` : v);
  return (
    <ul className="grid grid-cols-1 divide-y divide-line rounded-lg border border-line text-sm">
      {changes.map((c) => (
        <li key={c.key} className="grid grid-cols-1 gap-1 p-2">
          <div className="flex items-center justify-between gap-2"><b>{c.label}</b>{c.approval && <span className="rounded-full border border-silver px-2 text-xs">承認が必要</span>}</div>
          <div className="grid grid-cols-[3.5rem_1fr] gap-x-2"><span className="text-muted">変更前</span><span className="break-words line-through decoration-muted">{fmt(c, c.before)}</span></div>
          <div className="grid grid-cols-[3.5rem_1fr] gap-x-2"><span className="text-muted">変更後</span><span className="break-words font-semibold">{fmt(c, c.after)}</span></div>
        </li>
      ))}
    </ul>
  );
}
