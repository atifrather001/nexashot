import { useCallback, useEffect, useState } from "react";
import { Icon } from "../components/Icons";
import CaptureBar from "../components/CaptureBar";
import NavRail, { type LibraryView, type NavTarget } from "../components/NavRail";
import { collectionOf, COLLECTIONS, RECENT_DAYS, useFavorites } from "../lib/libraryViews";
import WindowChrome from "../components/WindowChrome";

interface CaptureFile {
  name: string;
  path: string;
  mtime: number;
  size: number;
}

interface Props {
  platform: string;
  onOpenCapture(dataUrl: string, name: string): void;
  onNewCapture(): void;
  onCapture(mode: string): void;
  onOpenSettings(): void;
  view: LibraryView;
  onNavigate(to: NavTarget): void;
}

export default function Library({ platform, onOpenCapture, onNewCapture, onCapture, onOpenSettings, view, onNavigate }: Props) {
  const favorites = useFavorites();
  const [collection, setCollection] = useState<string | null>(null);
  useEffect(() => { setCollection(null); }, [view]);
  const [captures, setCaptures] = useState<CaptureFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [dir, setDir] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const refresh = useCallback(async () => {
    if (!window.snapshot) return;
    setLoading(true);
    try {
      const dirInfo = await window.snapshot.libraryDir();
      setDir(dirInfo.dir);
      const list = await window.snapshot.libraryList();
      if (Array.isArray(list)) { setCaptures(list); setListError(null); }
      else setListError(list.error);
    } catch (err) {
      console.error("NexaShot: failed to list library", err);
      setListError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onChange = () => { void refresh(); };
    window.addEventListener("snapshot:library-changed", onChange);
    // Pick up captures synced from another device, or a cloud folder that
    // wasn't ready yet, when NexaShot comes back to the front.
    window.addEventListener("focus", onChange);
    return () => {
      window.removeEventListener("snapshot:library-changed", onChange);
      window.removeEventListener("focus", onChange);
    };
  }, [refresh]);

  const openCapture = async (file: CaptureFile) => {
    try {
      const response = await fetch(`file://${file.path}`);
      const blob = await response.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      onOpenCapture(dataUrl, file.name);
    } catch (err) {
      // Fallback: try opening via electron shell
      if (window.snapshot) {
        await window.snapshot.reveal(file.path);
      }
    }
  };

  const recentSince = Date.now() - RECENT_DAYS * 86400000;
  const shown = view === "captures" ? captures.filter((c) => c.mtime >= recentSince)
    : view === "favorites" ? captures.filter((c) => favorites.has(c.name))
    : view === "collections" ? (collection ? captures.filter((c) => collectionOf(c.name) === collection) : [])
    : captures;
  const groups = COLLECTIONS.map((g) => ({ ...g, items: captures.filter((c) => collectionOf(c.name) === g.id) })).filter((g) => g.items.length);
  const current = COLLECTIONS.find((g) => g.id === collection);
  const heading = view === "captures" ? { title: "Recent captures", sub: `Taken in the last ${RECENT_DAYS} days` }
    : view === "favorites" ? { title: "Favorites", sub: "Star a capture to keep it here" }
    : view === "collections" ? (current ? { title: current.label, sub: "Collection" } : { title: "Collections", sub: "Your captures, grouped by how they were taken" })
    : { title: "Library", sub: "Every capture in your Library folder" };
  const star = (c: CaptureFile) => (
    <span
      role="button"
      tabIndex={0}
      className={`fav-btn${favorites.has(c.name) ? " on" : ""}`}
      title={favorites.has(c.name) ? "Remove from Favorites" : "Add to Favorites"}
      onClick={(e) => { e.stopPropagation(); favorites.toggle(c.name); }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); favorites.toggle(c.name); } }}
    >
      <Icon.star size={15} />
    </span>
  );

  return (
    <div className="app-window library-screen">
      <WindowChrome platform={platform} title="NexaShot — Library" />

      <header className="library-header">
        <div className="library-actions">
          <button className="primary-btn lg" onClick={onNewCapture}>
            <Icon.allInOne size={18} /> New Capture
          </button>
          <CaptureBar onCapture={onCapture} className="in-library" />
          <button
            className={`view-btn first ${viewMode === "grid" ? "active" : ""}`}
            onClick={() => setViewMode("grid")}
            title="Grid view"
          >
            <Icon.grid size={17} />
          </button>
          <button
            className={`view-btn ${viewMode === "list" ? "active" : ""}`}
            onClick={() => setViewMode("list")}
            title="List view"
          >
            <Icon.list size={17} />
          </button>
          <button className="ghost-btn" onClick={refresh} title="Refresh">
            <Icon.refresh size={17} />
          </button>
        </div>
      </header>

      <div className="library-body">
        <NavRail className="library-rail" active={view} onNavigate={onNavigate} onOpenSettings={onOpenSettings} />

        <main className="library-main">
          {listError && captures.length === 0 ? (
            <div className="empty-state">
              <Icon.layers size={48} />
              <h3>NexaShot can't open your Library folder</h3>
              <p>{dir ?? "The folder"} isn't available right now. If it's in iCloud, OneDrive or Google Drive, check that the app is signed in and syncing.</p>
              <div className="empty-actions">
                <button className="primary-btn lg" onClick={() => void refresh()}><Icon.refresh size={18} /> Try again</button>
                <button className="ghost-btn" onClick={onOpenSettings}><Icon.sliders size={17} /> Library location</button>
              </div>
            </div>
          ) : loading && captures.length === 0 ? (
            <div className="empty-state">
              <Icon.layers size={40} />
              <h3>Loading library…</h3>
            </div>
          ) : captures.length === 0 ? (
            <div className="empty-state">
              <Icon.layers size={48} />
              <h3>No captures yet</h3>
              <p>Take your first screenshot and it will appear here automatically.</p>
              <CaptureBar onCapture={onCapture} className="in-empty" />
            </div>
          ) : (
          <>
            <div className="view-head">
              {current && view === "collections" && (
                <button className="ghost-btn view-back" onClick={() => setCollection(null)} title="All collections"><Icon.chevron size={16} /></button>
              )}
              <div>
                <h2>{heading.title}</h2>
                <p>{heading.sub} · {view === "collections" && !current ? `${groups.length} collections` : `${shown.length} ${shown.length === 1 ? "capture" : "captures"}`}</p>
              </div>
            </div>
            {view === "collections" && !current ? (
              <div className="collection-grid">
                {groups.map((g) => (
                  <button key={g.id} className="collection-card" onClick={() => setCollection(g.id)}>
                    <div className="collection-stack">
                      {g.items.slice(0, 3).map((c, i) => <img key={c.path} src={`file://${c.path}`} alt="" style={{ ["--i" as string]: i }} />)}
                    </div>
                    <div className="capture-info">
                      <div className="capture-name">{g.label}</div>
                      <div className="capture-meta">{g.items.length} {g.items.length === 1 ? "capture" : "captures"}</div>
                    </div>
                  </button>
                ))}
              </div>
            ) : shown.length === 0 ? (
              <div className="empty-state small">
                {view === "favorites" ? <Icon.star size={40} /> : <Icon.image size={40} />}
                <h3>{view === "favorites" ? "No favorites yet" : "Nothing here yet"}</h3>
                <p>{view === "favorites" ? "Hover over a capture and click its star to add it here." : `No captures in the last ${RECENT_DAYS} days.`}</p>
              </div>
            ) : viewMode === "grid" ? (
            <div className="capture-grid">
              {shown.map((c) => (
                <button
                  key={c.path}
                  className="capture-card"
                  onClick={() => void openCapture(c)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    void window.snapshot?.reveal(c.path);
                  }}
                >
                  <div className="capture-thumb">
                    <img src={`file://${c.path}`} alt={c.name} />
                    {star(c)}
                    <div className="capture-overlay">
                      <Icon.layers size={20} />
                    </div>
                  </div>
                  <div className="capture-info">
                    <div className="capture-name">{c.name}</div>
                    <div className="capture-meta">
                      {new Date(c.mtime).toLocaleDateString()} · {(c.size / 1024).toFixed(0)} KB
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="capture-list">
              {shown.map((c) => (
                <button
                  key={c.path}
                  className="capture-row"
                  onClick={() => void openCapture(c)}
                >
                  <div className="row-thumb">
                    <img src={`file://${c.path}`} alt={c.name} />
                  </div>
                  <div className="row-info">
                    <div className="row-name">{c.name}</div>
                    <div className="row-meta">
                      {new Date(c.mtime).toLocaleString()} · {(c.size / 1024).toFixed(0)} KB
                    </div>
                  </div>
                  <div className="row-actions">
                    {star(c)}
                    <button className="icon-btn small" onClick={(e) => { e.stopPropagation(); void window.snapshot?.reveal(c.path); }} title="Show in folder">
                      <Icon.folder size={15} />
                    </button>
                  </div>
                </button>
              ))}
            </div>
            )}
          </>
          )}
        </main>
      </div>

      {dir && (
        <div className="library-footer">
          <span className="library-path">{dir}</span>
          <button className="ghost-btn" onClick={() => { void window.snapshot?.libraryOpenFolder(); }} title="Open in Finder/Explorer">
            <Icon.folder size={15} /> Open folder
          </button>
        </div>
      )}
    </div>
  );
}
