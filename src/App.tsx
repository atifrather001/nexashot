import { useCallback, useEffect, useState } from "react";
import Home from "./screens/Home";
import Library from "./screens/Library";
import type { LibraryView, NavTarget } from "./components/NavRail";
import EditorScreen from "./editor/EditorScreen";
import CaptureModal from "./screens/CaptureModal";
import SettingsModal from "./screens/SettingsModal";
import TextResultModal from "./screens/TextResultModal";
import { makeSampleCapture } from "./lib/sample";
import type { EditorDoc, TextGrabResult } from "./lib/types";

function detectPlatform(): string {
  const forced = new URLSearchParams(window.location.search).get("platform");
  if (forced === "win32" || forced === "darwin") return forced;
  if (window.snapshot?.platform) return window.snapshot.platform;
  const p = (navigator.userAgentData?.platform ?? navigator.platform ?? "").toLowerCase();
  return p.includes("win") ? "win32" : "darwin";
}

function imageSize(src: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve({ w: 1600, h: 1000 });
    img.src = src;
  });
}

type Screen = "home" | "library" | "editor";

export default function App() {
  const [platform] = useState(detectPlatform);
  const [screen, setScreen] = useState<Screen>("home");
  const [libraryView, setLibraryView] = useState<LibraryView>("library");
  const navigate = useCallback((to: NavTarget) => {
    if (to === "home") setScreen("home");
    else { setLibraryView(to); setScreen("library"); }
  }, []);
  const [doc, setDoc] = useState<EditorDoc | null>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureMode, setCaptureMode] = useState("all-in-one");
  const [toast, setToast] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Bumped on every new document so the editor remounts with the new capture
  // instead of keeping the previous image when a capture starts from the editor.
  const [docSeq, setDocSeq] = useState(0);
  const [textResult, setTextResult] = useState<TextGrabResult | null>(null);
  const [textBusy, setTextBusy] = useState(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((t) => (t === message ? null : t)), 2600);
  }, []);

  const openDoc = useCallback(async (dataUrl: string, name: string) => {
    const { w, h } = await imageSize(dataUrl);
    setDoc({ name, width: w, height: h, image: dataUrl, objects: [] });
    setDocSeq((n) => n + 1);
    setCaptureOpen(false);
    setScreen("editor");
  }, []);

  const loadSample = useCallback(async () => {
    const url = makeSampleCapture();
    setDoc({ name: "NexaShot Sample Capture.png", width: 1600, height: 1000, image: url, objects: [] });
    setDocSeq((n) => n + 1);
    setCaptureOpen(false);
    setScreen("editor");
  }, []);

  // A new capture: open it, and say so when it's also on the clipboard.
  const openCapture = useCallback((dataUrl: string, name: string, copied?: boolean) => {
    void openDoc(dataUrl, name);
    if (copied) showToast("Copied to clipboard, ready to paste");
  }, [openDoc, showToast]);

  // Captures started from the tray, app menu or global shortcut arrive here.
  useEffect(() => window.snapshot?.onCaptureResult?.((r) => { openCapture(r.dataUrl, r.name, r.copied); }), [openCapture]);
  useEffect(() => window.snapshot?.onTextResult?.((r) => { setCaptureOpen(false); setTextResult(r); }), []);

  const showText = useCallback((r: TextGrabResult) => { setCaptureOpen(false); setTextResult(r); }, []);
  // Grab Text on an image that's already open in the editor.
  const grabTextFrom = useCallback(async (dataUrl: string) => {
    if (!window.snapshot?.recognizeText) return;
    setTextBusy(true);
    try { setTextResult(await window.snapshot.recognizeText(dataUrl)); }
    catch (err) { setTextResult({ ok: false, error: String(err) }); }
    finally { setTextBusy(false); }
  }, []);
  const grabMore = useCallback(() => { setTextResult(null); setCaptureMode("text"); setCaptureOpen(true); }, []);
  const textModal = (
    <TextResultModal result={textResult} busy={textBusy} onClose={() => { setTextResult(null); setTextBusy(false); }} onAgain={window.snapshot ? grabMore : undefined} />
  );

  // Deep links for manual QA: ?screen=editor opens the sample, ?screen=capture
  // opens the capture picker. Harmless in the desktop build.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("screen");
    if (q === "editor") void loadSample();
    if (q === "capture") setCaptureOpen(true);
    if (q === "library") setScreen("library");
  }, [loadSample]);

  if (doc) {
    return (
      <>
        <EditorScreen
          key={docSeq}
          doc={doc}
          platform={platform}
          onExit={() => { setDoc(null); setScreen("library"); }}
          onNewCapture={() => { setCaptureMode("choose"); setCaptureOpen(true); }}
          onCapture={(mode) => { setCaptureMode(mode); setCaptureOpen(true); }}
          onToast={showToast}
          onOpenSettings={() => setSettingsOpen(true)}
          onGrabText={window.snapshot?.recognizeText ? (url) => { void grabTextFrom(url); } : undefined}
        />
        <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        <CaptureModal
          open={captureOpen}
          mode={captureMode}
          onClose={() => setCaptureOpen(false)}
          onPicked={openCapture}
          onSample={() => { void loadSample(); }}
          onError={showToast}
          onText={showText}
        />
        {textModal}
        {toast && <div className="toast">{toast}</div>}
      </>
    );
  }

  return (
    <>
      {screen === "library" ? (
        <Library
          platform={platform}
          onOpenCapture={openDoc}
          onNewCapture={() => { setCaptureMode("choose"); setCaptureOpen(true); }}
          onCapture={(mode) => { setCaptureMode(mode); setCaptureOpen(true); }}
          onOpenSettings={() => setSettingsOpen(true)}
          view={libraryView}
          onNavigate={navigate}
        />
      ) : (
        <Home
          platform={platform}
          thumbnail={null}
          onCapture={(mode) => { setCaptureMode(mode); setCaptureOpen(true); }}
          onOpenLibrary={() => navigate("library")}
          onNavigate={navigate}
          onOpenEditor={() => { void loadSample(); }}
          onSample={() => { void loadSample(); }}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <CaptureModal
        open={captureOpen}
        mode={captureMode}
        onClose={() => setCaptureOpen(false)}
        onPicked={openCapture}
        onSample={() => { void loadSample(); }}
        onError={showToast}
        onText={showText}
      />
      {textModal}
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
