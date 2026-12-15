import { useEffect, useState } from "react";
import type { ThemePref } from "../lib/types";

// Light / dark: <html data-theme> follows prefers-color-scheme. In the desktop
// app the main process sets nativeTheme.themeSource from Settings, which flips
// prefers-color-scheme itself, so "Light" and "Dark" pin it and "System"
// follows macOS / Windows. In a plain browser the choice is kept in
// localStorage and applied here.
const KEY = "nexashot.theme";
const media = typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)") : null;
let browserPref: ThemePref = (() => {
  try { const v = localStorage.getItem(KEY); return v === "light" || v === "dark" ? v : "system"; } catch { return "system"; }
})();

function apply() {
  const isDesktop = !!window.snapshot?.setTheme;
  const dark = !isDesktop && browserPref !== "system" ? browserPref === "dark" : !!media?.matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

/** Call once before the first render so the page never flashes the wrong theme. */
export function initTheme() {
  apply();
  media?.addEventListener("change", apply);
}

export async function getThemePref(): Promise<ThemePref> {
  return window.snapshot?.getTheme ? window.snapshot.getTheme() : browserPref;
}

export async function setThemePref(pref: ThemePref): Promise<ThemePref> {
  if (window.snapshot?.setTheme) {
    const saved = await window.snapshot.setTheme(pref);
    apply();
    return saved;
  }
  browserPref = pref;
  try { localStorage.setItem(KEY, pref); } catch { /* private mode */ }
  apply();
  return pref;
}

export function useThemePref() {
  const [pref, setPref] = useState<ThemePref | null>(null);
  useEffect(() => { void getThemePref().then(setPref); }, []);
  return [pref, async (p: ThemePref) => setPref(await setThemePref(p))] as const;
}
