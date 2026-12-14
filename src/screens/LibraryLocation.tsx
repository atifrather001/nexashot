import { useEffect, useState } from "react";
import type { LibraryLocation as Loc } from "../lib/types";

// Settings section: where captures are saved. Picking a folder inside Google
// Drive, OneDrive or Dropbox lets that provider's desktop app sync the Library.
export default function LibraryLocation() {
  const api = window.snapshot;
  const [loc, setLoc] = useState<Loc | null>(null);
  const [pending, setPending] = useState<{ dir: string | null; label: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => { void api?.libraryLocation?.().then(setLoc); }, [api]);
  if (!api?.libraryLocation || !loc) return null;

  const propose = (dir: string | null, label: string) => {
    setMsg(null);
    const target = dir ?? loc.defaultDir;
    if (target === loc.dir) { setMsg({ kind: "ok", text: "NexaShot already saves there." }); return; }
    setPending({ dir, label });
  };
  const choose = async () => {
    const dir = await api.libraryChooseFolder?.();
    if (dir) propose(dir, dir);
  };
  const apply = async (move: boolean) => {
    if (!pending || !api.librarySetLocation) return;
    setBusy(true);
    try {
      const r = await api.librarySetLocation({ dir: pending.dir, move });
      setLoc(r.location);
      if (!r.ok) { setMsg({ kind: "error", text: r.error ?? "Couldn't use that folder." }); return; }
      const moved = move ? ` Moved ${r.moved} capture${r.moved === 1 ? "" : "s"}${r.failed ? `; ${r.failed} couldn't be moved and stayed in the old folder` : ""}.` : "";
      setMsg({ kind: "ok", text: `New captures now save to this folder.${moved}` });
      setPending(null);
      window.dispatchEvent(new Event("snapshot:library-changed"));
    } finally { setBusy(false); }
  };

  const where = (dir: string) => loc.cloud.find((c) => dir === c.root || dir.startsWith(c.root + (dir.includes("\\") ? "\\" : "/")))?.service;
  const current = where(loc.dir);

  return (
    <div className="libloc">
      <div className="section-label">Library location</div>
      <div className="libloc-current">
        <div className="libloc-path" title={loc.dir}>
          {current && <span className="libloc-badge">{current}</span>}
          {!current && loc.isDefault && <span className="libloc-badge plain">Default</span>}
          <code><span dir="ltr">{loc.dir}</span></code>
        </div>
        <button className="ghost-btn sm" onClick={() => { void api.libraryOpenFolder(); }}>Show</button>
      </div>
      <div className="libloc-options">
        {loc.cloud.map((c) => (
          <button key={c.root} className="ghost-btn sm" disabled={busy} onClick={() => propose(c.dir, `${c.service} › NexaShot`)} title={c.dir}>Use {c.service}</button>
        ))}
        <button className="ghost-btn sm" disabled={busy} onClick={() => { void choose(); }}>Choose folder…</button>
        {!loc.isDefault && <button className="ghost-btn sm" disabled={busy} onClick={() => propose(null, "the default folder")}>Use default</button>}
      </div>
      {pending && (
        <div className="libloc-confirm">
          <p>Save captures to <strong>{pending.label}</strong>?{loc.count ? ` Your ${loc.count} existing capture${loc.count === 1 ? "" : "s"} can move there too.` : ""}</p>
          <div className="libloc-actions">
            {loc.count > 0 && <button className="primary-btn sm" disabled={busy} onClick={() => { void apply(true); }}>{busy ? "Moving…" : `Move ${loc.count} capture${loc.count === 1 ? "" : "s"} too`}</button>}
            <button className={loc.count > 0 ? "ghost-btn sm" : "primary-btn sm"} disabled={busy} onClick={() => { void apply(false); }}>{loc.count > 0 ? "Only new captures" : "Use this folder"}</button>
            <button className="ghost-btn sm" disabled={busy} onClick={() => setPending(null)}>Cancel</button>
          </div>
        </div>
      )}
      {msg && <p className={msg.kind === "error" ? "shortcut-warn" : "shortcut-ok"}>{msg.text}</p>}
      <p className="settings-note">
        To keep your captures in the cloud, pick a folder inside Google Drive, OneDrive or Dropbox. Their desktop app uploads it, and the Library shows what's in the folder.
        {loc.cloud.length === 0 ? " No synced cloud folder was found on this computer; install the provider's desktop app, then choose its folder." : ""}
      </p>
    </div>
  );
}
