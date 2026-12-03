"use client";
import { createContext, useContext, useState } from "react";
import { DEFAULT_PREFS, PREFS_COOKIE, THEMES, type Prefs } from "@/lib/prefs";

interface Ctx { prefs: Prefs; set: (p: Partial<Prefs>) => void; reset: () => void }
const PrefsCtx = createContext<Ctx>({ prefs: DEFAULT_PREFS, set: () => {}, reset: () => {} });

function persist(p: Prefs) {
  document.cookie = `${PREFS_COOKIE}=${encodeURIComponent(JSON.stringify(p))}; path=/; max-age=31536000; samesite=lax`;
  const h = document.documentElement;
  h.dataset.theme = p.theme;
  h.dataset.text = p.textSize;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEMES.find((t) => t.id === p.theme)?.bg ?? "#0a0a0b");
  h.dataset.density = p.density;
  h.dataset.contrast = p.contrast;
}
/** 表示設定。変更は即時反映し、この端末のCookieに保存する。 */
export function PrefsProvider({ initial, children }: { initial: Prefs; children: React.ReactNode }) {
  const [prefs, setPrefs] = useState(initial);
  const apply = (p: Prefs) => { setPrefs(p); persist(p); };
  return <PrefsCtx.Provider value={{ prefs, set: (x) => apply({ ...prefs, ...x }), reset: () => apply(DEFAULT_PREFS) }}>{children}</PrefsCtx.Provider>;
}
export const usePrefs = () => useContext(PrefsCtx);
