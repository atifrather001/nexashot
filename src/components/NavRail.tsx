import { Icon } from "./Icons";

export type LibraryView = "library" | "captures" | "favorites" | "collections";
export type NavTarget = "home" | LibraryView;

const ITEMS: Array<{ id: NavTarget; label: string; icon: typeof Icon.grid; title: string }> = [
  { id: "home", label: "Home", icon: Icon.layers, title: "Home" },
  { id: "library", label: "Library", icon: Icon.grid, title: "Every capture in your Library folder" },
  { id: "captures", label: "Captures", icon: Icon.image, title: "Captures from the last 7 days" },
  { id: "favorites", label: "Favorites", icon: Icon.star, title: "Captures you starred" },
  { id: "collections", label: "Collections", icon: Icon.folder, title: "Captures grouped by type" },
];

// The left navigation on Home and the Library.
export default function NavRail({ active, onNavigate, onOpenSettings, className }: {
  active: NavTarget; onNavigate(to: NavTarget): void; onOpenSettings(): void; className: string;
}) {
  return (
    <nav className={className} aria-label="Navigation">
      <div className="rail-brand">
        <img className="brand-mark" src="./app-icon.png" alt="NexaShot" draggable={false} />
      </div>
      {ITEMS.map((it) => (
        <button key={it.id} className={`nav-btn${active === it.id ? " active" : ""}`} onClick={() => onNavigate(it.id)} title={it.title} aria-current={active === it.id ? "page" : undefined}>
          <it.icon size={19} /><span>{it.label}</span>
        </button>
      ))}
      <div className="rail-grow" />
      <button className="nav-btn" onClick={onOpenSettings}><Icon.sliders size={19} /><span>Settings</span></button>
      {window.snapshot?.showAbout && <button className="nav-btn" onClick={() => window.snapshot?.showAbout?.()}><Icon.sparkle size={19} /><span>About</span></button>}
      <div className="rail-avatar" title="Local account">AR</div>
    </nav>
  );
}
