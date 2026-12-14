import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icons";
import type { TextGrabResult } from "../lib/types";

interface Props {
  result: TextGrabResult | null;
  busy?: boolean;
  onClose(): void;
  onAgain?(): void;
}

// Shows the text read from a capture. The text is already on the clipboard when
// this opens; it can be edited here and copied again.
export default function TextResultModal({ result, busy, onClose, onAgain }: Props) {
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    setText(result?.text ?? "");
    setCopied(Boolean(result?.ok && result.text));
  }, [result]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (!result && !busy) return null;

  const copy = async () => {
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopied(true);
  };
  const lineCount = text ? text.split("\n").length : 0;
  const empty = result?.ok && !result.text?.trim();

  return (
    <div className="modal-scrim" onClick={onClose} role="presentation">
      <div className="modal text-modal" role="dialog" aria-modal="true" aria-label="Grabbed text" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <div>
            <h2>Grabbed text</h2>
            <p>
              {busy ? "Reading text…"
                : result?.error ? "NexaShot couldn't read text from that area."
                : empty ? "No text was found in that area."
                : copied ? `Copied to the clipboard · ${lineCount} line${lineCount === 1 ? "" : "s"} · read on this device` : "Edit the text, then copy it."}
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon.close size={18} /></button>
        </header>
        <div className="modal-body text-body">
          {busy && <div className="loading"><span className="spinner" /> Reading text…</div>}
          {!busy && result?.error && <div className="note">{result.error}</div>}
          {!busy && result?.ok && (
            <>
              {result.image && <img className="text-source" src={result.image} alt="Grabbed area" />}
              <textarea
                ref={area}
                className="text-output"
                value={text}
                spellCheck={false}
                onChange={(e) => { setText(e.target.value); setCopied(false); }}
                placeholder="No text found"
              />
            </>
          )}
        </div>
        <footer className="modal-foot">
          {onAgain && <button className="ghost-btn" onClick={onAgain}><Icon.grabText size={16} /> Grab more text</button>}
          <button className="ghost-btn" onClick={onClose}>Close</button>
          <button className="primary-btn" disabled={busy || !text} onClick={() => { void copy(); }}>
            <Icon.copy size={16} /> {copied ? "Copied" : "Copy text"}
          </button>
        </footer>
      </div>
    </div>
  );
}
