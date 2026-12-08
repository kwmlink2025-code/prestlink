"use client";
import { useEffect, useRef, useState } from "react";

/**
 * 指・タッチペンでの手書きサイン。値は hidden input(name) に PNG の dataURL で入る。
 * ずれ防止:
 *  - 押した位置は「表示中の大きさ」と「キャンバスの画素数」の比率で毎回換算する(画面の大きさが途中で変わってもずれない)
 *  - 表示の大きさが変わったら(全画面・回転・アドレスバーの伸縮)キャンバスを作り直し、書いた線を引き継ぐ
 *  - 全画面中は背景のスクロールを止め、キーボードを閉じる
 */
export function SignaturePad({ name = "signature" }: { name?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [value, setValue] = useState("");
  const [full, setFull] = useState(false);
  const drawing = useRef(false);
  const last = useRef<[number, number] | null>(null);
  const valueRef = useRef("");

  // 表示サイズに合わせてキャンバスの画素数を合わせる(書いた線は引き継ぐ)
  useEffect(() => {
    const c = ref.current!;
    const fit = () => {
      const r = c.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      if (w === 0 || h === 0 || (c.width === w && c.height === h)) return;
      const saved = valueRef.current;
      c.width = w; c.height = h;
      if (saved) { const img = new Image(); img.onload = () => c.getContext("2d")!.drawImage(img, 0, 0, w, h); img.src = saved; }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  // 全画面中は背景をスクロールさせない・入力中のキーボードを閉じる
  useEffect(() => {
    if (!full) return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [full]);

  /** 画面上の位置 → キャンバスの画素位置 */
  const pos = (e: React.PointerEvent): [number, number] => {
    const c = ref.current!, r = c.getBoundingClientRect();
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height];
  };
  const pen = () => {
    const c = ref.current!, ctx = c.getContext("2d")!, r = c.getBoundingClientRect();
    ctx.lineWidth = 3 * (c.width / Math.max(1, r.width)); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#000"; ctx.fillStyle = "#000";
    return ctx;
  };
  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    drawing.current = true; ref.current!.setPointerCapture(e.pointerId);
    const p = pos(e); last.current = p;
    const ctx = pen(); ctx.beginPath(); ctx.arc(p[0], p[1], ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill(); // 点も残す
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current || !last.current) return;
    e.preventDefault();
    const p = pos(e), ctx = pen();
    ctx.beginPath(); ctx.moveTo(...last.current); ctx.lineTo(...p); ctx.stroke();
    last.current = p;
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false; last.current = null;
    const v = ref.current!.toDataURL("image/png");
    valueRef.current = v; setValue(v);
  };
  const clear = () => { const c = ref.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); valueRef.current = ""; setValue(""); };

  return (
    <div className={full ? "fixed inset-0 z-50 flex flex-col gap-2 bg-bg p-3" : "grid grid-cols-1 gap-2"} style={full ? { height: "100dvh", paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" } : undefined}>
      <div className="flex items-center justify-between text-sm"><span className="font-semibold">受領者サイン{full && "（枠いっぱいに書けます）"}</span>
        <button type="button" onClick={() => setFull(!full)} className="min-h-10 rounded-md border border-line px-3">{full ? "閉じる" : "全画面で書く"}</button></div>
      <canvas ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}
        aria-label="サイン入力エリア" className={`block w-full select-none rounded-lg bg-white ${full ? "min-h-0 flex-1" : "h-48"}`} style={{ touchAction: "none", overscrollBehavior: "contain" }} />
      <input type="hidden" name={name} value={value} />
      <div className="flex gap-2"><button type="button" onClick={clear} className="min-h-12 flex-1 rounded-lg border border-line bg-surface2">書き直す</button>
        {full && <button type="button" onClick={() => setFull(false)} className="min-h-12 flex-1 rounded-lg bg-accent font-semibold text-white disabled:opacity-50" disabled={!value}>✔ このサインで決定</button>}</div>
      {/* 書いた後も同じ高さを保つ(消すと枠の大きさが変わり、サインが引き伸ばされるため) */}
      <p className={`text-xs text-muted ${value ? "invisible" : ""}`} aria-hidden={!!value}>枠内に指またはペンで署名してください</p>
    </div>
  );
}
