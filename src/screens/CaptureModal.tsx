import { useEffect, useRef, useState, type ReactElement } from "react";
import { Icon } from "../components/Icons";
import { prettyAccel } from "./SettingsModal";
import type { CaptureSource, TextGrabResult } from "../lib/types";

interface Props {
  open: boolean;
  mode: string;
  onClose(): void;
  onPicked(dataUrl: string, name: string, copied?: boolean): void;
  onSample(): void;
  onError(message: string): void;
  onText(result: TextGrabResult): void;
}

interface CaptureTool {
  id: string;
  label: string;
  icon: (p: { size?: number }) => ReactElement;
  hint: string;
}

// Modes that start capturing as soon as the window opens.
const DIRECT_MODES = ["region", "all-in-one", "scrolling", "text"];

const CAPTURE_TOOLS: CaptureTool[] = [
  { id: "all-in-one", label: "All-in-One", icon: Icon.allInOne, hint: "One tool, every grab" },
  { id: "region", label: "Region", icon: Icon.region, hint: "Drag or click a panel" },
  { id: "window", label: "Window", icon: Icon.window, hint: "Snap a window" },
  { id: "fullscreen", label: "Fullscreen", icon: Icon.fullscreen, hint: "Whole display" },
  { id: "scrolling", label: "Scrolling", icon: Icon.scrolling, hint: "Long pages" },
  { id: "video", label: "Video", icon: Icon.video, hint: "Record screen" },
  { id: "text", label: "Grab Text", icon: Icon.grabText, hint: "OCR any text" },
];

export default function CaptureModal({ open, mode, onClose, onPicked, onSample, onError, onText }: Props) {
  const [sources, setSources] = useState<CaptureSource[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [grabbing, setGrabbing] = useState<string | null>(null);
  const [showRegionPicker, setShowRegionPicker] = useState(false);
  // What the "select an area" panel is for while the screen overlay is up.
  const [picking, setPicking] = useState<"region" | "scrolling" | "text">("region");
  const [needsPermission, setNeedsPermission] = useState(false);
  // Started from a main-screen button rather than from this picker.
  const direct = useRef(false);
  const closeIfDirect = () => { if (direct.current) { direct.current = false; onClose(); } };
  // A direct start that ended with a message: show the picker under it.
  const directEnded = () => { if (direct.current) { direct.current = false; setDirectFailed(true); } };
  const [areaKeys, setAreaKeys] = useState<string>("");
  useEffect(() => {
    if (!open) return;
    void window.snapshot?.shortcuts?.get().then((s) => setAreaKeys(prettyAccel(s.actions.find((a) => a.id === "allInOne")?.accelerator ?? "").join(" ")));
  }, [open]);

  // A direct start (from a main-screen button) grabs the screen itself, and two
  // screen reads at once make one of them fail, so the source list waits until
  // that capture has ended without a result.
  const [directFailed, setDirectFailed] = useState(false);
  const waitForDirect = DIRECT_MODES.includes(mode) && !directFailed;
  useEffect(() => {
    if (!open || showRegionPicker || waitForDirect) return;
    setSources(null);
    if (!window.snapshot) return;
    let alive = true;
    setBusy(true);
    window.snapshot
      .captureDesktop()
      .then((list) => { if (alive) setSources(list.filter((s) => s.thumbnail)); })
      .catch((err: unknown) => { if (alive) setNote(String(err)); })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [open, showRegionPicker, waitForDirect]);

  const pick = async (source: CaptureSource) => {
    if (!window.snapshot) return;
    setGrabbing(source.id);
    setNote(null);
    try {
      const grabbed = await window.snapshot.captureGrab(source.id);
      if (!grabbed.ok || !grabbed.thumbnail) {
        setNote("That source returned no image. Try another, or use the sample capture.");
        return;
      }
      // Auto-save to library, and open it under the same file name.
      const ts = new Date().toISOString().slice(0, 19).replace(/:/g, "-");
      const fileName = `NexaShot ${source.kind === "screen" ? "Fullscreen" : "Window"} ${ts}.png`;
      const saved = window.snapshot.librarySave ? await window.snapshot.librarySave({ dataUrl: grabbed.thumbnail, name: fileName }) : null;
      onPicked(grabbed.thumbnail, fileName, !!saved?.copied);
    } catch (err) {
      setNote(`Capture failed: ${String(err)}`);
    } finally {
      setGrabbing(null);
    }
  };

  const pickRegion = async () => {
    if (!window.snapshot) return;
    setNote(null);
    setNeedsPermission(false);
    setPicking("region");
    setShowRegionPicker(true);
    try {
      const result = await window.snapshot.captureRegion();
      if (result.ok && result.dataUrl) {
        const ts = new Date().toISOString().slice(0, 19).replace(/:/g, "-");
        const fileName = `NexaShot Region ${ts}.png`;
        const saved = await window.snapshot.librarySave({ dataUrl: result.dataUrl, name: fileName });
        onPicked(result.dataUrl, fileName, !!saved?.copied);
        return;
      }
      if (result.error === "permission") {
        setNeedsPermission(true);
        setNote("NexaShot needs Screen Recording permission to capture. Turn it on for NexaShot in System Settings → Privacy & Security → Screen & System Audio Recording, then quit and reopen NexaShot.");
      } else if (result.error === "no-image") {
        setNote("The screen returned no image. Try again, or use the sample capture.");
      } else {
        closeIfDirect();
      }
    } catch (err) {
      setNote(`Region capture failed: ${String(err)}`);
    } finally {
      setShowRegionPicker(false);
      directEnded();
    }
  };

  // Scrolling: drag around the part that scrolls, then scroll it; NexaShot
  // stitches the frames into one tall image.
  const pickScrolling = async () => {
    if (!window.snapshot) return;
    setNote(null);
    setNeedsPermission(false);
    setPicking("scrolling");
    setShowRegionPicker(true);
    try {
      const result = await window.snapshot.captureScrolling();
      if (result.ok && result.dataUrl) {
        const ts = new Date().toISOString().slice(0, 19).replace(/:/g, "-");
        const fileName = `NexaShot Scrolling ${ts}.png`;
        const saved = await window.snapshot.librarySave({ dataUrl: result.dataUrl, name: fileName });
        onPicked(result.dataUrl, fileName, !!saved?.copied);
        return;
      }
      if (result.error === "permission") {
        setNeedsPermission(true);
        setNote("NexaShot needs Screen Recording permission to capture. Turn it on for NexaShot in System Settings → Privacy & Security → Screen & System Audio Recording, then quit and reopen NexaShot.");
      } else if (result.error === "no-image") {
        setNote("The screen returned no image. Try again.");
      } else if (result.error) {
        setNote(result.error);
      } else {
        closeIfDirect();
      }
    } catch (err) {
      setNote(`Scrolling capture failed: ${String(err)}`);
    } finally {
      setShowRegionPicker(false);
      directEnded();
    }
  };

  // Grab Text: drag around some text; it's read on the device and copied.
  const pickText = async () => {
    if (!window.snapshot) return;
    setNote(null);
    setNeedsPermission(false);
    setPicking("text");
    setShowRegionPicker(true);
    try {
      const result = await window.snapshot.captureText();
      if (result.canceled && !result.error) { closeIfDirect(); return; }
      if (result.error === "permission") {
        setNeedsPermission(true);
        setNote("NexaShot needs Screen Recording permission to read the screen. Turn it on for NexaShot in System Settings → Privacy & Security → Screen & System Audio Recording, then quit and reopen NexaShot.");
        return;
      }
      onText(result);
    } catch (err) {
      setNote(`Grab Text failed: ${String(err)}`);
    } finally {
      setShowRegionPicker(false);
      directEnded();
    }
  };

  // Opened from a capture button on the main screen: start right away, and
  // close again if the capture is cancelled (Esc) instead of showing the picker.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!open) { autoStarted.current = false; direct.current = false; setDirectFailed(false); return; }
    if (autoStarted.current || !window.snapshot) return;
    const start = mode === "scrolling" ? pickScrolling : mode === "text" ? pickText : mode === "region" || mode === "all-in-one" ? pickRegion : null;
    if (!start) return;
    autoStarted.current = true;
    direct.current = true;
    void start();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  // Esc closes the capture window.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const captureBrowserScreen = async () => {
    setBusy(true);
    setNote(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = stream.getVideoTracks()[0];
      const video = document.createElement("video");
      video.srcObject = stream;
      await video.play();
      await new Promise((r) => setTimeout(r, 220));
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext("2d")!.drawImage(video, 0, 0);
      track.stop();
      onPicked(canvas.toDataURL("image/png"), "Screen Capture.png");
    } catch (err) {
      const message =
        err instanceof Error && err.name === "NotAllowedError"
          ? "Screen capture permission was declined. Use the sample capture to try the editor."
          : "Browser capture is unavailable here. Use the sample capture.";
      setNote(message);
      onError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-scrim" onClick={onClose} role="presentation">
      <div className="modal" role="dialog" aria-modal="true" aria-label="Capture" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <div>
            <h2>New {modeLabel(mode)} capture</h2>
            <p>{window.snapshot ? "Choose how you want to capture your screen." : "This preview runs in a browser; the desktop build captures natively."}</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon.close size={18} /></button>
        </header>

        <div className="modal-body">
          {busy && !showRegionPicker && <div className="loading"><span className="spinner" /> Reading available displays…</div>}

          {showRegionPicker && (
            <div className="region-instructions">
              <div className="region-icon">{picking === "scrolling" ? <Icon.scrolling size={32} /> : picking === "text" ? <Icon.grabText size={32} /> : <Icon.region size={32} />}</div>
              {picking === "scrolling" ? (
                <>
                  <h3>Scrolling capture</h3>
                  <p>Click the part of the window that scrolls, or drag around it, then scroll it down with the mouse wheel or trackpad. NexaShot joins it into one tall image. Click Done on the bar when you reach the end, or press Esc to cancel.</p>
                  <div className="region-shortcut">Select, then scroll down slowly</div>
                </>
              ) : picking === "text" ? (
                <>
                  <h3>Grab Text</h3>
                  <p>Drag around the text you want, or click a panel. NexaShot reads it on this device and copies it to the clipboard. Press Esc to cancel.</p>
                  <div className="region-shortcut">Drag around the text</div>
                </>
              ) : (
                <>
                  <h3>Select an area</h3>
                  <p>Click a highlighted window or panel, or drag across any part of your screen. Press Esc to cancel.</p>
                  <div className="region-shortcut">{areaKeys ? `${areaKeys}  ·  ` : ""}Click or drag to select</div>
                </>
              )}
            </div>
          )}

          {!showRegionPicker && sources && sources.length > 0 && (
            <>
              <div className="modal-sub">{sources.length} source{sources.length === 1 ? "" : "s"} available</div>
              <div className="capture-tools">
                {CAPTURE_TOOLS.map((t) => {
                  const Selected = t.icon;
                  return (
                    <button
                      key={t.id}
                      className={`capture-tool${mode === t.id ? " active" : ""}`}
                      onClick={() => {
                        // All-in-One: drag to select any area.
                        if (t.id === "region" || t.id === "all-in-one") { void pickRegion(); }
                        else if (t.id === "scrolling") { void pickScrolling(); }
                        else if (t.id === "text") { void pickText(); }
                        else if (t.id === "video") { setNote("Video recording isn't available yet."); }
                        else if (t.id === "window") {
                          const win = sources.find((s) => s.kind === "window");
                          if (win) void pick(win); else setNote("No other windows are open to capture.");
                        }
                        else { void pick(sources.find((s) => s.kind === "screen") ?? sources[0]); }
                      }}
                    >
                      <span className="tool-icon"><Selected size={20} /></span>
                      <span className="tool-label">{t.label}</span>
                      <span className="tool-hint">{t.hint}</span>
                    </button>
                  );
                })}
              </div>

              <div className="source-section">
                <div className="section-label">Or pick a specific source</div>
                <div className="source-grid">
                  {sources.map((s) => (
                    <button
                      key={s.id}
                      className={`source${grabbing === s.id ? " grabbing" : ""}`}
                      onClick={() => { if (s.thumbnail) void pick(s); }}
                    >
                      <span className="source-shot">
                        {s.thumbnail ? <img src={s.thumbnail} alt="" /> : null}
                        <span className={`source-kind ${s.kind}`}>{s.kind === "screen" ? <Icon.fullscreen size={12} /> : <Icon.window size={12} />}</span>
                      </span>
                      <span className="source-name">{s.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {!window.snapshot && (
            <div className="browser-capture">
              <button className="primary-btn lg" onClick={() => { void captureBrowserScreen(); }} disabled={busy}>
                <Icon.allInOne size={18} /> Capture this screen
              </button>
              <p>Chromium asks for a screen to share, captures one frame, then releases it.</p>
            </div>
          )}

          {note && <div className="note">{note}</div>}
          {needsPermission && window.snapshot && (
            <button className="primary-btn" onClick={() => { void window.snapshot?.openPermissionSettings(); }}>
              Open Screen Recording settings
            </button>
          )}

          {!showRegionPicker && sources && sources.length === 0 && (
            <div className="note">
              macOS is currently blocking screen recording for this app. Enable it in System Settings →
              Privacy &amp; Security → Screen Recording, or continue with the sample.
            </div>
          )}
        </div>

        <footer className="modal-foot">
          {showRegionPicker ? (
            <button className="ghost-btn" onClick={() => { setShowRegionPicker(false); }}><Icon.close size={16} /> Back</button>
          ) : (
            <>
              <button className="ghost-btn" onClick={onSample}><Icon.sparkle size={16} /> Use sample capture</button>
              <button className="ghost-btn" onClick={onClose}>Cancel</button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

function modeLabel(mode: string) {
  const map: Record<string, string> = {
    "all-in-one": "All-in-One", region: "Region", window: "Window", fullscreen: "Fullscreen",
    scrolling: "Scrolling", video: "Video", text: "text",
  };
  return map[mode] ?? "All-in-One";
}
