import { useCallback, useEffect, useState } from "react";

// Favorites are kept by file name, so they survive a Library move.
const KEY = "snapshot.favorites";
const read = (): Set<string> => {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { return new Set(); }
};

export function useFavorites() {
  const [set, setSet] = useState<Set<string>>(read);
  useEffect(() => {
    const sync = () => setSet(read());
    window.addEventListener("snapshot:favorites", sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener("snapshot:favorites", sync); window.removeEventListener("storage", sync); };
  }, []);
  const toggle = useCallback((name: string) => {
    const next = read();
    if (next.has(name)) next.delete(name); else next.add(name);
    localStorage.setItem(KEY, JSON.stringify([...next]));
    window.dispatchEvent(new Event("snapshot:favorites"));
  }, []);
  return { has: (name: string) => set.has(name), toggle, size: set.size };
}

// Collections: captures grouped by how they were taken (from the file name).
export const COLLECTIONS = [
  { id: "region", label: "Region captures", match: /^(?:NexaShot|Snapshot) Region /i },
  { id: "scrolling", label: "Scrolling captures", match: /^(?:NexaShot|Snapshot) Scrolling /i },
  { id: "fullscreen", label: "Full screen", match: /^(?:NexaShot|Snapshot) Fullscreen /i },
  { id: "window", label: "Windows", match: /^(?:NexaShot|Snapshot) Window /i },
  { id: "other", label: "Other images", match: /./ },
];

export function collectionOf(name: string) {
  return (COLLECTIONS.find((c) => c.match.test(name)) ?? COLLECTIONS[COLLECTIONS.length - 1]).id;
}

export const RECENT_DAYS = 7;
