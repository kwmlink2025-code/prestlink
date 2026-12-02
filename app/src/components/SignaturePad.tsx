"use client";
import { useEffect, useRef, useState } from "react";

/** 指・タッチペン入力。全画面表示、書き直し対応。値は hidden input(name)。 */
export function SignaturePad({ name = "signature" }: { name?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [value, setValue] = useState("");
  const [full, setFull] = useState(false);
  const drawing = useRef(false);

  useEffect(() => {
    const c = ref.current!; const r = c.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
    const saved = value;
    c.width = r.width * dpr; c.height = r.height * dpr;
    const ctx = c.getContext("2d")!; ctx.scale(dpr, dpr); ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.strokeStyle = "#000";
    if (saved) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, r.width, r.height); img.src = saved; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);

  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const down = (e: React.PointerEvent) => { drawing.current = true; ref.current!.setPointerCapture(e.pointerId); const ctx = ref.current!.getContext("2d")!; ctx.beginPath(); ctx.moveTo(...pos(e)); };
  const move = (e: React.PointerEvent) => { if (!drawing.current) return; const ctx = ref.current!.getContext("2d")!; ctx.lineTo(...pos(e)); ctx.stroke(); };
  const up = () => { if (!drawing.current) return; drawing.current = false; setValue(ref.current!.toDataURL("image/png")); };
  const clear = () => { const c = ref.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setValue(""); };

  return (
    <div className={full ? "fixed inset-0 z-50 flex flex-col gap-2 bg-bg p-3" : "grid grid-cols-1 gap-2"}>
      <div className="flex items-center justify-between text-sm"><span className="font-semibold">受領者サイン</span>
        <button type="button" onClick={() => setFull(!full)} className="min-h-10 rounded-md border border-line px-3">{full ? "閉じる" : "全画面"}</button></div>
      <canvas ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        aria-label="サイン入力エリア" className={`w-full rounded-lg bg-white ${full ? "flex-1" : "h-48"}`} style={{ touchAction: "none" }} />
      <input type="hidden" name={name} value={value} />
      <div className="flex gap-2"><button type="button" onClick={clear} className="min-h-12 flex-1 rounded-lg border border-line bg-surface2">書き直す</button>
        {full && <button type="button" onClick={() => setFull(false)} className="min-h-12 flex-1 rounded-lg bg-accent font-semibold text-white" disabled={!value}>確定</button>}</div>
      {!value && <p className="text-xs text-muted">枠内に指またはペンで署名してください</p>}
    </div>
  );
}
