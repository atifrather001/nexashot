import type { ThemePref } from "../lib/types";
import { useThemePref } from "../theme/appearance";

const OPTIONS: Array<{ id: ThemePref; label: string }> = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

// Settings → Appearance: follow the OS (default), or pin light or dark.
export default function AppearanceSetting() {
  const [pref, setPref] = useThemePref();
  if (!pref) return null;
  return (
    <>
      <div className="section-label">Appearance</div>
      <div className="appearance-seg" role="radiogroup" aria-label="Appearance">
        {OPTIONS.map((o) => (
          <button
            key={o.id}
            role="radio"
            aria-checked={pref === o.id}
            className={pref === o.id ? "active" : ""}
            onClick={() => { void setPref(o.id); }}
          >
            <span className={`sw ${o.id}`} />
            {o.label}
          </button>
        ))}
      </div>
    </>
  );
}
