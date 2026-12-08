"use client";
import { useState } from "react";
import { MAX_ATTACH, MAX_ATTACH_CHARS } from "@/lib/request";
import { input } from "./ui";

interface Att { name: string; dataUrl: string }
/** 添付画像(最大3枚)。端末側で縮小し、hidden 項目(attName / attData)でフォームに載せる。 */
export function ImageAttachments({ label = "添付写真・資料（任意）" }: { label?: string }) {
  const [list, setList] = useState<Att[]>([]);
  const [msg, setMsg] = useState("");
  async function add(files: FileList | null) {
    if (!files?.length) return;
    setMsg("画像を縮小しています…");
    const out: Att[] = [];
    for (const file of [...files].slice(0, MAX_ATTACH - list.length)) {
      try {
        const bmp = await createImageBitmap(file);
        let data = "";
        for (const [w, q] of [[1200, 0.8], [1000, 0.7], [800, 0.6], [600, 0.5]]) {
          const k = Math.min(1, w / Math.max(bmp.width, bmp.height));
          const c = document.createElement("canvas");
          c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
          const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
          data = c.toDataURL("image/jpeg", q);
          if (data.length <= MAX_ATTACH_CHARS) break;
        }
        if (data.length > MAX_ATTACH_CHARS) { setMsg(`⚠ ${file.name} は大きすぎて追加できません`); continue; }
        out.push({ name: file.name.slice(0, 60), dataUrl: data });
      } catch { setMsg(`⚠ ${file.name} は画像として読み込めません(JPEG・PNGを選んでください)`); }
    }
    setList((l) => [...l, ...out]);
    if (out.length) setMsg("");
  }
  return (
    <div className="grid grid-cols-1 gap-2 text-sm">
      <div className="font-semibold">{label}（{list.length}/{MAX_ATTACH}）</div>
      {list.length < MAX_ATTACH && <input type="file" accept="image/jpeg,image/png,image/webp" multiple className={input} aria-label="画像を選ぶ" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />}
      {msg && <p role="status" className="text-xs">{msg}</p>}
      <div className="grid grid-cols-3 gap-2">
        {list.map((a, n) => (
          <div key={n} className="relative aspect-square overflow-hidden rounded-lg border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.dataUrl} alt={a.name} className="h-full w-full object-cover" />
            <button type="button" aria-label={`${a.name}を外す`} onClick={() => setList((l) => l.filter((_, i) => i !== n))} className="absolute right-0 top-0 min-h-11 min-w-11 bg-black/70 text-white">✕</button>
            <input type="hidden" name="attName" value={a.name} /><input type="hidden" name="attData" value={a.dataUrl} />
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">画像のみ（最大{MAX_ATTACH}枚）。PDFなどの資料は、特記事項に内容を書くか、担当者へお送りください。</p>
    </div>
  );
}
