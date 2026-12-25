import { useEffect, useState } from "react";
import { Icon } from "../components/Icons";
import type { ShortcutState } from "../lib/types";
import LibraryLocation from "./LibraryLocation";
import CopySetting from "./CopySetting";
import UpdateSetting from "./UpdateSetting";
import AppearanceSetting from "./AppearanceSetting";

interface Props {
  open: boolean;
  onClose(): void;
}

const isMac = (window.snapshot?.platform ?? navigator.platform.toLowerCase()).includes("darwin") || /mac/i.test(navigator.platform);

/** Turn an Electron accelerator into readable key caps, e.g. ⌘ ⇧ A. */
export function prettyAccel(accel: string) {
  if (!accel) return [];
  return accel.split("+").map((k) => {
    const map: Record<string, string> = isMac
      ? { CommandOrControl: "⌘", CmdOrCtrl: "⌘", Command: "⌘", Cmd: "⌘", Control: "⌃", Ctrl: "⌃", Alt: "⌥", Option: "⌥", Shift: "⇧" }
      : { CommandOrControl: "Ctrl", CmdOrCtrl: "Ctrl", Command: "Win", Control: "Ctrl", Ctrl: "Ctrl", Alt: "Alt", Option: "Alt", Shift: "Shift" };
    if (k === "PrintScreen") return "Print Screen";
    return map[k] ?? k;
  });
}

/** Build an Electron accelerator from a key press, or null while only modifiers are held. */
function accelFromEvent(e: KeyboardEvent): string | null {
  const key = e.key;
  if (["Meta", "Control", "Alt", "Shift", "CapsLock", "Fn"].includes(key)) return null;
  let main: string;
  if (/^Key[A-Z]$/.test(e.code)) main = e.code.slice(3);
  else if (/^Digit\d$/.test(e.code)) main = e.code.slice(5);
  else if (/^F\d{1,2}$/.test(key)) main = key;
  else {
    const named: Record<string, string> = {
      ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", " ": "Space",
      Enter: "Return", Escape: "Escape", Tab: "Tab", Backspace: "Backspace", Delete: "Delete",
      Home: "Home", End: "End", PageUp: "PageUp", PageDown: "PageDown", PrintScreen: "PrintScreen",
      Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Backquote: "`", Backslash: "\\",
    };
    main = named[key] ?? named[e.code] ?? (key.length === 1 ? key.toUpperCase() : "");
  }
  if (!main) return null;
  const mods: string[] = [];
  if (e.metaKey) mods.push(isMac ? "Command" : "Super");
  if (e.ctrlKey) mods.push("Control");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  return [...mods, main].join("+");
}

export default function SettingsModal({ open, onClose }: Props) {
  const [state, setState] = useState<ShortcutState | null>(null);
  const [recording, setRecording] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, { kind: "error" | "ok"; text: string }>>({});
  const api = window.snapshot?.shortcuts;

  useEffect(() => {
    if (!open || !api) return;
    void api.get().then(setState);
  }, [open, api]);

  // Recording a new shortcut: pause the global ones so pressing the old
  // combination doesn't take a capture, then save the first full combination.
  useEffect(() => {
    if (!recording || !api) return;
    void api.pause(true);
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape" && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) { setRecording(null); return; }
      const accel = accelFromEvent(e);
      if (!accel) return;
      const action = recording;
      setRecording(null);
      void api.set(action, accel).then((r) => {
        setState(r.state);
        setMessages((m) => ({ ...m, [action]: r.ok ? { kind: "ok", text: "Saved. Works from any app." } : { kind: "error", text: r.error ?? "Couldn't use that shortcut." } }));
      });
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      void api.pause(false).then(() => api.get().then(setState));
    };
  }, [recording, api]);

  if (!open) return null;

  const update = async (action: string, accel: string) => {
    if (!api) return;
    const r = await api.set(action, accel);
    setState(r.state);
    setMessages((m) => ({ ...m, [action]: r.ok ? { kind: "ok", text: accel ? "Restored the default." : "Shortcut turned off." } : { kind: "error", text: r.error ?? "Couldn't use that shortcut." } }));
  };

  return (
    <div className="modal-scrim" onClick={onClose} role="presentation">
      <div className="modal settings-modal" role="dialog" aria-modal="true" aria-label="Settings" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <div>
            <h2>Settings</h2>
            <p>Light or dark, where captures are saved, and the shortcuts that work even when NexaShot is in the background.</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon.close size={18} /></button>
        </header>

        <div className="modal-body">
          <AppearanceSetting />
          <LibraryLocation />
          <CopySetting />
          <UpdateSetting />
          <div className="section-label">Capture shortcuts</div>
          {!api && <div className="note">Shortcuts are available in the desktop app.</div>}
          {state && (
            <div className="shortcut-list">
              {state.actions.map((a) => {
                const msg = messages[a.id];
                const isRec = recording === a.id;
                return (
                  <div className="shortcut-row" key={a.id}>
                    <div className="shortcut-name">
                      <strong>{a.label}</strong>
                      {a.status === "taken" && <span className="shortcut-warn">Another app is using this key, so it won't fire. Pick a different one.</span>}
                      {msg && <span className={msg.kind === "error" ? "shortcut-warn" : "shortcut-ok"}>{msg.text}</span>}
                    </div>
                    <button
                      className={`shortcut-keys${isRec ? " recording" : ""}${a.status === "taken" ? " taken" : ""}`}
                      onClick={() => { setMessages((m) => ({ ...m, [a.id]: undefined as never })); setRecording(isRec ? null : a.id); }}
                      title="Click, then press the new shortcut"
                    >
                      {isRec ? <span className="rec-hint">Press keys… (Esc to cancel)</span>
                        : a.accelerator ? prettyAccel(a.accelerator).map((k, i) => <kbd key={i}>{k}</kbd>)
                        : <span className="rec-hint">Off</span>}
                    </button>
                    <div className="shortcut-actions">
                      {a.accelerator !== a.default && <button className="ghost-btn sm" onClick={() => { void update(a.id, a.default); }}>Default</button>}
                      {a.accelerator && <button className="ghost-btn sm" onClick={() => { void update(a.id, ""); }}>Turn off</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <p className="settings-note">
            Running another capture app too? The usual capture keys ({isMac ? "⌃ ⇧ C, ⇧ ⌘ O" : "Print Screen"}) are left alone, and NexaShot won't let you pick them.
            {isMac ? "macOS screenshot keys (⌘ ⇧ 3, 4 and 5) are protected as well." : "Windows screenshot keys (Win+Shift+S, Print Screen) are protected as well."}
          </p>
        </div>

        <footer className="modal-foot">
          {window.snapshot?.showAbout && <button className="ghost-btn" onClick={() => window.snapshot?.showAbout?.()}>About NexaShot</button>}
          {api && <button className="ghost-btn" onClick={() => { void api.reset().then((s) => { setState(s); setMessages({}); }); }}>Reset all to defaults</button>}
          <button className="primary-btn" onClick={onClose}>Done</button>
        </footer>
      </div>
    </div>
  );
}
