import { useEffect, useState } from "react";
import type { UpdateState } from "../lib/types";

// Settings → Updates: one click checks GitHub, downloads the newest installer and opens it.
export default function UpdateSetting() {
  const api = window.snapshot?.updates;
  const [state, setState] = useState<UpdateState | null>(null);
  useEffect(() => {
    if (!api) return;
    void api.get().then(setState);
    return api.onState(setState);
  }, [api]);
  if (!api || !state) return null;
  return (
    <>
      <div className="section-label">Updates</div>
      <div className="toggle-row update-row">
        <span>
          <strong>NexaShot {state.current}</strong>
          <small role="status" className={state.status === "error" ? "update-error" : undefined}>
            {state.text || "Downloads the newest version from GitHub and opens the installer."}
          </small>
        </span>
        <button className="ghost-btn sm" onClick={() => api.act(state.action)}>{state.button}</button>
      </div>
    </>
  );
}
