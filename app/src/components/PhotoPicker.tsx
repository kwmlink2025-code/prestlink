"use client";
import { useState } from "react";

async function compress(file: File, max = 1280, quality = 0.7): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", quality);
}
/** カメラ直起動(スマホ)、圧縮、進捗表示、削除。値は hidden input(name)でフォームに載る。 */
export function PhotoPicker({ name, label, max = 6 }: { name: string; label: string; max?: number }) {
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files].slice(0, max - photos.length);
    setBusy({ done: 0, total: list.length });
    const out: string[] = [];
    for (const f of list) { out.push(await compress(f)); setBusy({ done: out.length, total: list.length }); }
    setPhotos((p) => [...p, ...out]); setBusy(null);
  }
  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="text-sm font-semibold">{label}（{photos.length}/{max}）</div>
      <div className="grid grid-cols-3 gap-2">
        {photos.map((p, i) => (
          <div key={i} className="relative aspect-square overflow-hidden rounded-lg border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p} alt={`${label} ${i + 1}`} className="h-full w-full object-cover" />
            <button type="button" aria-label="削除" onClick={() => setPhotos(photos.filter((_, j) => j !== i))} className="absolute right-1 top-1 min-h-8 min-w-8 rounded-full bg-black/70 text-white">✕</button>
            <input type="hidden" name={name} value={p} />
          </div>
        ))}
        {photos.length < max && (
          <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-silver text-sm text-silver">
            <span className="text-2xl" aria-hidden>📷</span>撮影・選択
            <input type="file" accept="image/*" capture="environment" multiple className="sr-only" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
          </label>
        )}
      </div>
      {busy && <p role="status" className="text-xs text-muted">圧縮中… {busy.done}/{busy.total}</p>}
    </div>
  );
}
