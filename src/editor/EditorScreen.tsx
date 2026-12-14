import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactElement } from "react";
import CaptureBar from "../components/CaptureBar";
import { Icon } from "../components/Icons";
import WindowChrome from "../components/WindowChrome";
import { brand } from "../theme/tokens";
import type { EditorDoc, SceneObject, ToolId } from "../lib/types";
import { DROP_TOOLS, HIGHLIGHT_YELLOW, initialState, makeDropObject, reducer, TOOL_META } from "./state";
import CanvasStage from "./CanvasStage";
import Inspector from "./Inspector";
import { loadImage, renderComposite } from "./render";
import { makeSampleCapture } from "../lib/sample";

const TOOL_ICONS: Record<ToolId, (p: { size?: number }) => ReactElement> = {
  move: Icon.move, arrow: Icon.arrow, line: Icon.line, shape: Icon.shape, callout: Icon.callout,
  text: Icon.text, blur: Icon.blur, highlight: Icon.highlight, stamp: Icon.stamp, step: Icon.step,
  crop: Icon.crop, resize: Icon.resize, cutout: Icon.cutout, spotlight: Icon.spotlight,
  magnify: Icon.magnify, eraser: Icon.eraser, fill: Icon.fill, select: Icon.select, patch: Icon.select,
};

interface Props {
  doc: EditorDoc;
  platform: string;
  onExit(): void;
  onNewCapture(): void;
  onCapture?(mode: string): void;
  onToast(message: string): void;
  onOpenSettings(): void;
  onGrabText?(dataUrl: string): void;
}

export default function EditorScreen({ doc, platform, onExit, onNewCapture, onCapture, onToast, onOpenSettings, onGrabText }: Props) {
  const [state, dispatch] = useReducer(reducer, doc, initialState);
  const [defaults, setDefaults] = useState<Partial<SceneObject>>({
    color: brand.blue,
    fill: "#FFFFFF",
    strokeWidth: 6,
    opacity: 100,
    shadow: false,
    shape: "rounded",
    blur: 18,
    fontFamily: "Noto Sans",
    fontSize: 34,
  });
  // Highlight keeps its own colour (yellow by default) so picking one for it
  // doesn't recolour arrows and text, and vice versa.
  const [highlightColor, setHighlightColor] = useState(HIGHLIGHT_YELLOW);
  const defaultsFor = (tool: ToolId): Partial<SceneObject> =>
    tool === "highlight" ? { ...defaults, color: highlightColor } : defaults;
  // Captures from high-resolution (HiDPI) screens have more pixels, so new marks
  // scale up with the image and look the same size on screen as on a 1x display.
  const docScale = Math.max(1, Math.min(state.doc.width, state.doc.height) / 1100);
  const drawDefaultsFor = (tool: ToolId): Partial<SceneObject> => {
    const d = defaultsFor(tool);
    return { ...d, strokeWidth: (d.strokeWidth ?? 6) * docScale, fontSize: Math.round((d.fontSize ?? 34) * docScale) };
  };
  const setToolDefaults = (patch: Partial<SceneObject>) => {
    if (state.tool === "highlight" && patch.color) {
      setHighlightColor(patch.color);
      const { color: _c, ...rest } = patch;
      if (Object.keys(rest).length) setDefaults((d) => ({ ...d, ...rest }));
      return;
    }
    setDefaults((d) => ({ ...d, ...patch }));
  };
  const [shareOpen, setShareOpen] = useState(false);
  const canvasArea = useRef<HTMLElement>(null);
  const [fitZoom, setFitZoom] = useState(1);
  const manualZoom = useRef(false);
  const [panKey, setPanKey] = useState(false);
  const [busy, setBusy] = useState(false);

  const selected = state.doc.objects.find((o) => o.id === state.selectedId) ?? null;

  // NexaShot opens captures "fit to window"; recompute on resize.
  useEffect(() => {
    const el = canvasArea.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth - 64;
      const h = el.clientHeight - 64 - 34 - 30;
      if (w <= 0 || h <= 0) return;
      setFitZoom(Math.min(1, Math.min(w / state.doc.width, h / state.doc.height)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [state.doc.width, state.doc.height]);

  useEffect(() => {
    if (!manualZoom.current) dispatch({ type: "zoom", zoom: fitZoom });
  }, [fitZoom]);

  const toast = useCallback((m: string) => {
    dispatch({ type: "toast", message: m });
    window.setTimeout(() => dispatch({ type: "toast", message: null }), 2400);
  }, []);

  useEffect(() => { if (state.toast) onToast(state.toast); }, [state.toast, onToast]);

  // Share menu: close on outside click or Escape.
  useEffect(() => {
    if (!shareOpen) return;
    const onDown = (e: PointerEvent) => {
      const el = e.target as Element | null;
      if (el && el.closest(".share-wrap")) return;
      setShareOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape") setShareOpen(false); };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onEsc);
    };
  }, [shareOpen]);

  const save = useCallback(async (scale = 1) => {
    setBusy(true);
    try {
      let dataUrl = await renderComposite(state.doc);
      if (scale !== 1) {
        const img = await loadImage(dataUrl);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        dataUrl = c.toDataURL("image/png");
      }
      if (window.snapshot) {
        const res = await window.snapshot.savePng({ dataUrl, suggestedName: state.doc.name });
        toast(res.saved ? `Saved to ${res.filePath}` : "Save cancelled");
      } else {
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = state.doc.name;
        a.click();
        toast("Capture downloaded");
      }
    } finally { setBusy(false); }
  }, [state.doc, toast]);

  const copy = useCallback(async () => {
    const dataUrl = await renderComposite(state.doc);
    if (window.snapshot) {
      const r = await window.snapshot.copyImage(dataUrl).catch(() => ({ copied: false }));
      toast(r.copied ? "Copied to clipboard" : "Couldn't copy to the clipboard");
    } else {
      try {
        const blob = await (await fetch(dataUrl)).blob();
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        toast("Copied to clipboard");
      } catch {
        toast("Clipboard image writes need the desktop app");
      }
    }
  }, [state.doc, toast]);

  const applyCrop = useCallback(async () => {
    const cropObjects = state.doc.objects.filter((o) => o.tool === "crop");
    const rect = cropObjects[cropObjects.length - 1];
    if (!rect) { toast("Drag a crop region first"); return; }
    const x = Math.min(rect.x, rect.x + rect.w);
    const y = Math.min(rect.y, rect.y + rect.h);
    const w = Math.abs(rect.w);
    const h = Math.abs(rect.h);
    if (w < 20 || h < 20) { toast("Crop region is too small"); return; }
    let image = state.doc.image;
    if (image) {
      const img = await loadImage(image);
      const c = document.createElement("canvas");
      c.width = Math.round(w);
      c.height = Math.round(h);
      c.getContext("2d")!.drawImage(img, x, y, w, h, 0, 0, w, h);
      image = c.toDataURL("image/png");
    }
    const objects = state.doc.objects
      .filter((o) => o.tool !== "crop")
      .map((o) => ({ ...o, x: o.x - x, y: o.y - y }));
    dispatch({ type: "doc", doc: { ...state.doc, image, width: Math.round(w), height: Math.round(h), objects } });
    dispatch({ type: "tool", tool: "move" });
    toast(`Cropped to ${Math.round(w)} × ${Math.round(h)}`);
  }, [state.doc, toast]);

  const resizeCanvas = useCallback(async (width: number, height: number) => {
    let image = state.doc.image;
    if (image) {
      const img = await loadImage(image);
      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      const g = c.getContext("2d")!;
      g.fillStyle = "#fff";
      g.fillRect(0, 0, width, height);
      g.drawImage(img, 0, 0, width, height);
      image = c.toDataURL("image/png");
    }
    dispatch({ type: "doc", doc: { ...state.doc, image, width, height } });
  }, [state.doc]);

  const assign = useCallback((patch: Partial<SceneObject>) => {
    if (selected) dispatch({ type: "update", id: selected.id, patch });
  }, [selected]);

  // Keyboard shortcuts — mirrors NexaShot's single-letter tool keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT") return;
      if (meta && e.key.toLowerCase() === "z") {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? "redo" : "undo" });
        return;
      }
      if (meta && e.key.toLowerCase() === "s") { e.preventDefault(); void save(); return; }
      if (meta && e.key.toLowerCase() === "c") { e.preventDefault(); void copy(); return; }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (state.selectedId) { e.preventDefault(); dispatch({ type: "delete", id: state.selectedId }); }
        return;
      }
      if (e.key === "Escape") { dispatch({ type: "select", id: null }); dispatch({ type: "editText", id: null }); return; }
      if (e.key === " ") { setPanKey(true); return; }
      if (meta) return;
      const meta2 = TOOL_META.find((t) => t.hint.toLowerCase() === e.key.toLowerCase());
      if (meta2) dispatch({ type: "tool", tool: meta2.id });
    };
    const onKeyUp = (e: KeyboardEvent) => { if (e.key === " ") setPanKey(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [save, copy, state.selectedId]);

  // Clicking Arrow, Line, Text, Highlight or Callout drops a ready-made annotation
  // in the middle of what you can see, selected so you can drag it into place.
  // Middle of the part of the capture you can currently see, in document pixels.
  const visibleCenter = () => {
    let cx = state.doc.width / 2;
    let cy = state.doc.height / 2;
    const inner = canvasArea.current?.querySelector(".stage-inner");
    const scroller = canvasArea.current?.querySelector(".stage-scroll");
    if (inner && scroller) {
      const a = inner.getBoundingClientRect();
      const v = scroller.getBoundingClientRect();
      const l = Math.max(a.left, v.left), r = Math.min(a.right, v.right);
      const t = Math.max(a.top, v.top), b = Math.min(a.bottom, v.bottom);
      if (r > l && b > t) { cx = ((l + r) / 2 - a.left) / state.zoom; cy = ((t + b) / 2 - a.top) / state.zoom; }
    }
    return { cx, cy };
  };

  const pickTool = (id: ToolId) => {
    if (!DROP_TOOLS.includes(id) || !state.doc.image) { dispatch({ type: "tool", tool: id }); return; }
    const { cx, cy } = visibleCenter();
    // Repeated clicks cascade so new annotations don't land on top of each other.
    const n = state.doc.objects.filter((o) => o.tool === id).length % 6;
    const object = makeDropObject(id, cx + n * 28 * docScale, cy + n * 28 * docScale, state.doc, drawDefaultsFor(id));
    dispatch({ type: "drop", object });
    if (id === "text" || id === "callout") dispatch({ type: "editText", id: object.id });
  };

  // Stamp library: clicking a stamp drops it, selected, ready to drag and resize.
  const dropStamp = (stampId: string) => {
    setDefaults((d) => ({ ...d, stamp: stampId }));
    if (!state.doc.image) return;
    const { cx, cy } = visibleCenter();
    const n = state.doc.objects.filter((o) => o.tool === "stamp").length % 6;
    const object = makeDropObject("stamp", cx + n * 44, cy + n * 30, state.doc, { ...defaults, stamp: stampId });
    dispatch({ type: "drop", object });
  };

  const [railTip, setRailTip] = useState<{ id: ToolId; left: number; top: number } | null>(null);
  const showTip = (id: ToolId, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setRailTip({ id, left: r.right + 10, top: r.top + r.height / 2 });
  };

  const groups = useMemo(() => {
    const out = new Map<number, typeof TOOL_META>();
    TOOL_META.forEach((t) => {
      const arr = out.get(t.group) ?? [];
      arr.push(t);
      out.set(t.group, arr);
    });
    return [...out.entries()].sort((a, b) => a[0] - b[0]);
  }, []);

  const zoomPct = Math.round(state.zoom * 100);
  const mod = platform === "darwin" ? "⌘" : "Ctrl+";

  return (
    <div className={`app-window editor${panKey ? " panning" : ""}`} data-past={state.past.length} data-future={state.future.length} data-objects={state.doc.objects.length} data-tool={state.tool}>
      <WindowChrome platform={platform} title={`${state.doc.name} — NexaShot`} />

      <header className="editor-toolbar">
        <button className="tb tb-back" onClick={onExit} title="Back to Library">
          <Icon.chevron size={18} /><span>Library</span>
        </button>
        <div className="tb-divider" />
        {onCapture ? (
          <CaptureBar onCapture={onCapture} className="in-editor" />
        ) : (
          <button className="allinone" onClick={onNewCapture} title="New All-in-One capture">
            <Icon.allInOne size={18} /><span>All-in-One</span><Icon.chevron size={14} />
          </button>
        )}

        <div className="tb-group">
          <button className="tb" disabled={!state.past.length} onClick={() => dispatch({ type: "undo" })} title={`Undo (${mod}Z)`}><Icon.undo size={18} /></button>
          <button className="tb" disabled={!state.future.length} onClick={() => dispatch({ type: "redo" })} title={platform === "darwin" ? "Redo (⇧⌘Z)" : "Redo (Ctrl+Shift+Z)"}><Icon.redo size={18} /></button>
        </div>

        <div className="tb-divider" />

        <div className="zoom-group">
          <button className="tb" onClick={() => { manualZoom.current = true; dispatch({ type: "zoom", zoom: state.zoom - 0.1 }); }} title="Zoom out">−</button>
          <button className="zoom-label" onClick={() => { manualZoom.current = true; dispatch({ type: "zoom", zoom: 1 }); }} title="Reset zoom (100%)">{zoomPct}%</button>
          <button className="zoom-fit" onClick={() => { manualZoom.current = false; dispatch({ type: "zoom", zoom: fitZoom }); }} title="Fit to window">Fit</button>
          <button className="tb" onClick={() => { manualZoom.current = true; dispatch({ type: "zoom", zoom: state.zoom + 0.1 }); }} title="Zoom in">+</button>
        </div>

        <div className="tb-spacer" />

        {onGrabText && state.doc.image && (
          <button className="tb" onClick={() => { if (state.doc.image) onGrabText(state.doc.image); }} title="Copy the text in this image">
            <Icon.text size={17} /><span className="tb-text">Image Text</span>
          </button>
        )}
        <button className="tb" onClick={onOpenSettings} title="Settings and shortcuts"><Icon.sliders size={17} /><span className="tb-text">Settings</span></button>
        {window.snapshot?.showAbout && (
          <button className="tb" onClick={() => window.snapshot?.showAbout?.()} title="About NexaShot"><Icon.info size={17} /><span className="tb-text">About</span></button>
        )}
        <button className="tb" onClick={() => { void copy(); }} disabled={busy} title={`Copy All (${mod}C)`}><Icon.copy size={17} /><span className="tb-text">Copy</span></button>
        <button className="tb tb-save" onClick={() => { void save(); }} disabled={busy} title={`Save As (${mod}S)`}><Icon.save size={17} /><span className="tb-text">Save</span></button>
        <div className="share-wrap">
          <button className={`primary-btn${shareOpen ? " open" : ""}`} onClick={() => setShareOpen((v) => !v)}>
            <Icon.share size={16} /><span>Share</span><Icon.chevron size={13} />
          </button>
          {shareOpen && (
            <div className="menu" onMouseLeave={() => setShareOpen(false)}>
              <button onClick={() => { void copy(); setShareOpen(false); }}><Icon.copy size={15} />Copy for sharing</button>
              <button onClick={() => { void save(); setShareOpen(false); }}><Icon.save size={15} />Save as PNG…</button>
              <button onClick={() => { void save(0.5); setShareOpen(false); }}><Icon.image size={15} />Export web size (50%)</button>
              <div className="menu-sep" />
              <div className="menu-note">Local only — nothing is uploaded</div>
            </div>
          )}
        </div>
      </header>

      <div className="editor-body">
        <nav className="tool-rail" aria-label="Tools" onScroll={() => setRailTip(null)}>
          {groups.map(([gid, tools]) => (
            <div className="rail-group" key={gid}>
              {gid > 0 && <div className="rail-sep" />}
              {tools.map((t) => {
                const Ico = TOOL_ICONS[t.id];
                return (
                  <button
                    key={t.id}
                    className={`rail-btn${state.tool === t.id ? " active" : ""}`}
                    onClick={() => pickTool(t.id)}
                    onMouseEnter={(e) => showTip(t.id, e.currentTarget)}
                    onMouseLeave={() => setRailTip(null)}
                    onFocus={(e) => showTip(t.id, e.currentTarget)}
                    onBlur={() => setRailTip(null)}
                    aria-label={`${t.label} (${t.hint}): ${t.desc}`}
                    aria-pressed={state.tool === t.id}
                  >
                    <Ico size={19} />
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        {railTip && (() => {
          const meta = TOOL_META.find((t) => t.id === railTip.id);
          if (!meta) return null;
          return (
            <div className="rail-tip" role="tooltip" style={{ left: railTip.left, top: railTip.top }}>
              <div className="rail-tip-head">{meta.label}<kbd>{meta.hint}</kbd></div>
              <div className="rail-tip-desc">{meta.desc}</div>
            </div>
          );
        })()}

        <main className="canvas-area" ref={canvasArea}>
          <div className="canvas-meta">
            <span className="doc-name">{state.doc.name}</span>
            <span className="dot" />
            <span>{state.doc.width} × {state.doc.height}</span>
            <span className="dot" />
            <span>{state.doc.objects.filter((o) => o.tool !== "crop").length} annotation{state.doc.objects.filter((o) => o.tool !== "crop").length === 1 ? "" : "s"}</span>
            <button
              className="meta-action"
              onClick={() => dispatch({ type: "load", doc: { ...state.doc, image: makeSampleCapture(), width: 1600, height: 1000, objects: [] } })}
              title="Reload the sample capture"
            >
              <Icon.sparkle size={13} /> Sample capture
            </button>
          </div>
          <CanvasStage
            doc={state.doc}
            tool={state.tool}
            zoom={state.zoom}
            selectedId={state.selectedId}
            editingTextId={state.editingTextId}
            droppedId={state.droppedId}
            onSelect={(id) => dispatch({ type: "select", id })}
            onAdd={(object) => dispatch({ type: "add", object })}
            onUpdate={(id, patch, commit) => dispatch({ type: "update", id, patch, commit })}
            onDelete={(id) => dispatch({ type: "delete", id })}
            onEditText={(id) => dispatch({ type: "editText", id })}
            onBake={(image, add) => dispatch({ type: "bake", image, add })}
            onToast={toast}
            defaults={drawDefaultsFor(state.tool)}
          />
          <footer className="statusbar">
            <span className="status-hint">
              {selected?.tool === "callout" && !state.editingTextId
                ? "Callout — drag the orange dot or the pointer to aim it · double-click to edit the text"
                : state.tool === "move"
                ? "Drag annotations to move · corner handles resize"
                : state.tool === "stamp"
                  ? "Stamp — pick one on the right to drop it, then drag and resize it · or drag on the canvas to draw the last one"
                : state.tool === "callout" || selected?.tool === "callout"
                  ? "Callout — type in the bubble · drag the orange dot or the pointer to aim it · drag on empty space to draw another"
                : state.tool === "select"
                  ? "Selection — drag over the capture, then Fill, Delete, Duplicate or Copy · drag inside to move it"
                : DROP_TOOLS.includes(state.tool)
                  ? `${TOOL_META.find((t) => t.id === state.tool)?.label} — drag it into place · drag on empty space to draw another`
                  : `${TOOL_META.find((t) => t.id === state.tool)?.label} — drag on the canvas`}
            </span>
            <span className="status-right">
              <Icon.keyboard size={14} /> <kbd>{mod}Z</kbd> undo · <kbd>{mod}S</kbd> save · <kbd>Esc</kbd> deselect
            </span>
          </footer>
        </main>

        <Inspector
          doc={state.doc}
          tool={state.tool}
          selected={selected}
          defaults={defaultsFor(state.tool)}
          onDefaults={setToolDefaults}
          onSelected={assign}
          onCrop={() => { void applyCrop(); }}
          onCancelCrop={() => {
            const crops = state.doc.objects.filter((o) => o.tool === "crop");
            crops.forEach((c) => dispatch({ type: "delete", id: c.id }));
            dispatch({ type: "tool", tool: "move" });
          }}
          onResize={(w, h) => { void resizeCanvas(w, h); }}
          cropActive={state.doc.objects.some((o) => o.tool === "crop")}
          mod={mod}
          onStamp={dropStamp}
        />
      </div>

      {state.toast && <div className="toast">{state.toast}</div>}
    </div>
  );
}
