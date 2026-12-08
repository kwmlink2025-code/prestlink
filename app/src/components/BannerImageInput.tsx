"use client";
import { useState } from "react";
import { MAX_IMAGE_CHARS } from "@/lib/banner";
import { input } from "./ui";

/** 画像を端末側で縮小して hidden 項目に入れる */
export function BannerImageInput({ initial }: { initial?: string }) {
  const [data, setData] = useState(initial ?? "");
  const [msg, setMsg] = useState("");

  async function pick(file?: File) {
    if (!file) return;
    setMsg("画像を縮小しています…");
    try {
      const bmp = await createImageBitmap(file);
      let out = "";
      for (const [width, quality] of [[1200, 0.85], [1000, 0.75], [800, 0.7], [600, 0.6]]) {
        const scale = Math.min(1, width / bmp.width);
        const c = document.createElement("canvas");
        c.width = Math.round(bmp.width * scale);
        c.height = Math.round(bmp.height * scale);
        const ctx = c.getContext("2d")!;
        ctx.fillStyle = "#fff"; // 透過PNGはJPEGにすると黒くなるため白で塗る
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(bmp, 0, 0, c.width, c.height);
        out = c.toDataURL("image/jpeg", quality);
        if (out.length <= MAX_IMAGE_CHARS) break;
      }
      if (out.length > MAX_IMAGE_CHARS) return setMsg("⚠ 画像が大きすぎます。別の画像を選んでください");
      setData(out);
      setMsg("");
    } catch {
      setMsg("⚠ この画像は読み込めません(JPEG・PNGを選んでください)");
    }
  }

  return (
    <div className="grid grid-cols-1 gap-2 text-sm">
      <label className="grid grid-cols-1 gap-1">画像（任意・横長がおすすめ）<input type="file" accept="image/jpeg,image/png,image/webp" className={input} onChange={(e) => pick(e.target.files?.[0])} /></label>
      {msg && <p role="status" className="text-xs">{msg}</p>}
      {data && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={data} alt="選んだ画像" className="max-h-32 w-full rounded-md border border-line object-contain" />
          <button type="button" onClick={() => setData("")} className="min-h-11 rounded-md border border-line text-xs">画像を外す</button>
        </>
      )}
      <input type="hidden" name="imageData" value={data} />
    </div>
  );
}
