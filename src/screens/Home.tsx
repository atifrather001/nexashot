import { useEffect, useMemo, useRef } from "react";
import { makeSampleCapture } from "../lib/sample";
import { Icon } from "../components/Icons";
import WindowChrome from "../components/WindowChrome";
import Hero3D from "../components/Hero3D";
import ErrorBoundary from "../components/ErrorBoundary";
import CaptureBar from "../components/CaptureBar";
import NavRail, { type NavTarget } from "../components/NavRail";
import { useScrollProgress, useReveal, useCountUp } from "../lib/hooks";
import { brand, quickStyles, themeColors } from "../theme/tokens";

interface Props {
  platform: string;
  onCapture(mode: string): void;
  onOpenEditor(): void;
  onOpenLibrary(): void;
  onNavigate(to: NavTarget): void;
  onSample(): void;
  thumbnail: string | null;
  onOpenSettings(): void;
}

const CAPTURE_MODES = [
  { id: "all-in-one", label: "All-in-One", icon: Icon.allInOne, hint: "One tool, every grab" },
  { id: "region", label: "Region", icon: Icon.region, hint: "Drag any area" },
  { id: "window", label: "Window", icon: Icon.window, hint: "Snap a window" },
  { id: "fullscreen", label: "Fullscreen", icon: Icon.fullscreen, hint: "Whole display" },
  { id: "scrolling", label: "Scrolling", icon: Icon.scrolling, hint: "Long pages" },
  { id: "video", label: "Video", icon: Icon.video, hint: "Record screen" },
  { id: "text", label: "Grab Text", icon: Icon.grabText, hint: "OCR any text" },
];

const FEATURES = [
  {
    title: "Capture without breaking flow",
    body: "All-in-One reads your intent: drag a region, hover a window, or grab the full screen — no mode switching before you start.",
    icon: "allInOne" as const,
  },
  {
    title: "Perfect it in the editor",
    body: "Arrows, callouts, blur, spotlight and step numbers stay editable as objects, so the explanation survives the next screenshot.",
    icon: "layers" as const,
  },
  {
    title: "Share the moment",
    body: "Copy straight to the clipboard, save a retina PNG, or export a web-sized version for a ticket or a chat thread.",
    icon: "share" as const,
  },
];

export default function Home({ platform, onCapture, onOpenEditor, onOpenLibrary, onNavigate, onSample, thumbnail, onOpenSettings }: Props) {
  const heroRef = useRef<HTMLDivElement>(null);
  const fallbackThumb = useMemo(() => makeSampleCapture(900, 560), []);
  const thumb = thumbnail ?? fallbackThumb;
  const progress = useScrollProgress(heroRef);
  const featuresRef = useReveal<HTMLDivElement>();
  const stylesRef = useReveal<HTMLDivElement>();
  const libraryRef = useReveal<HTMLDivElement>();
  const platformRef = useReveal<HTMLDivElement>();

  useEffect(() => {
    // QA helper: ?scroll=<px> jumps the library view for screenshot checks.
    const target = Number(new URLSearchParams(window.location.search).get("scroll") ?? "0");
    if (!target) return;
    const el = document.querySelector(".home-scroll");
    if (el) el.scrollTop = target;
  }, []);

  const stats = useMemo(() => [
    { value: 1284, suffix: "", label: "Captures a month" },
    { value: 7, suffix: "", label: "Capture types" },
    { value: 23, suffix: "", label: "Annotation tools" },
    { value: 2, suffix: "", label: "Platforms" },
  ], []);
  const stat0 = useCountUp(stats[0].value, featuresRef.visible);
  const statValues = [stat0, stats[1].value, stats[2].value, stats[3].value];

  const recent = useMemo(() => ([
    { title: "Checkout regression.png", meta: "Today · 12 annotations", tag: "Review" },
    { title: "API handshake flow.png", meta: "Today · 6 annotations", tag: "Docs" },
    { title: "Onboarding tour.mp4", meta: "Yesterday · 1:42", tag: "Video" },
    { title: "Billing retry logic.png", meta: "Mon · 9 annotations", tag: "Bug" },
  ]), []);

  return (
    <div className="app-window home">
      <WindowChrome platform={platform} title="NexaShot" />

      <div className="home-shell">
        <NavRail className="home-rail" active="home" onNavigate={onNavigate} onOpenSettings={onOpenSettings} />

        <main className="home-main">
          <header className="home-top">
            <div className="top-brand">
              <span className="wordmark">NexaShot</span>
              <span className="version-pill">by NexaSecure</span>
            </div>
            <CaptureBar onCapture={onCapture} />
            <div className="top-actions">
              <div className="search">
                <Icon.search size={15} />
                <input placeholder="Search captures, text, tags" aria-label="Search captures" />
                <kbd>{platform === "darwin" ? "⌘K" : "Ctrl K"}</kbd>
              </div>
              <button className="icon-btn" title="Keyboard shortcuts"><Icon.keyboard size={17} /></button>
            </div>
          </header>

          <div className="home-scroll">
            <section className="hero" ref={heroRef} style={{ ["--p" as string]: progress }}>
              <div className="hero-sticky">
                <div className="hero-copy">
                  <span className="eyebrow"><Icon.sparkle size={14} /> NexaShot by NexaSecure · built for macOS & Windows</span>
                  <h1>Capture it.<br />Perfect it.<br /><span className="accent">Share it.</span></h1>
                  <p className="lede">
                    The screen capture and annotation workspace. Grab anything on screen,
                    explain it with real annotation objects, and hand it off without
                    touching another app.
                  </p>
                  <div className="hero-cta">
                    <button className="primary-btn lg" onClick={() => onCapture("all-in-one")}>
                      <Icon.allInOne size={18} /> New capture
                    </button>
                    <button className="ghost-btn lg" onClick={onSample}>
                      <Icon.play size={16} /> Try the sample
                    </button>
                  </div>
                  <div className="hero-meta">
                    <span><Icon.check size={14} /> No account required</span>
                    <span><Icon.check size={14} /> Runs fully offline</span>
                  </div>
                  <div className="scroll-cue" style={{ opacity: 1 - progress * 1.8 }}>
                    <i />
                    <span>Scroll to explore</span>
                  </div>
                </div>

                <div className="hero-visual">
                  <ErrorBoundary label="hero"><Hero3D scroll={progress} /></ErrorBoundary>
                  <div className="float-card fc-1" style={{ transform: `translate3d(0, ${progress * -46}px, 0)` }}>
                    <span className="fc-k">All-in-One</span>
                    <span className="fc-v">Region grabbed</span>
                  </div>
                  <div className="float-card fc-2" style={{ transform: `translate3d(0, ${progress * 30}px, 0)` }}>
                    <span className="fc-k">Annotations</span>
                    <span className="fc-v">6 objects</span>
                  </div>
                </div>

              </div>
            </section>

            <section className="capture-strip">
              <div className="section-head">
                <h2>One tool. Seven ways to grab.</h2>
                <p>Pick a mode or let All-in-One infer it from the first drag.</p>
              </div>
              <div className="mode-grid">
                {CAPTURE_MODES.map((m, i) => (
                  <button
                    key={m.id}
                    className={`mode-card${i === 0 ? " primary" : ""}`}
                    onClick={() => onCapture(m.id)}
                    style={{ animationDelay: `${i * 45}ms` }}
                  >
                    <span className="mode-icon"><m.icon size={22} /></span>
                    <span className="mode-label">{m.label}</span>
                    <span className="mode-hint">{m.hint}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className={`features ${featuresRef.visible ? "in" : ""}`} ref={featuresRef.ref}>
              <div className="section-head">
                <h2>From grab to explanation in one window</h2>
              </div>
              <div className="feature-grid">
                {FEATURES.map((f, i) => {
                  const Ico = Icon[f.icon];
                  return (
                    <article className="feature-card" key={f.title} style={{ transitionDelay: `${i * 90}ms` }}>
                      <span className="feature-icon"><Ico size={20} /></span>
                      <h3>{f.title}</h3>
                      <p>{f.body}</p>
                    </article>
                  );
                })}
              </div>
              <div className="stat-strip">
                {stats.map((s, i) => (
                  <div className="stat" key={s.label}>
                    <strong>{statValues[i].toLocaleString()}{s.suffix}</strong>
                    <span>{s.label}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className={`styles ${stylesRef.visible ? "in" : ""}`} ref={stylesRef.ref}>
              <div className="styles-copy">
                <span className="eyebrow"><Icon.layers size={14} /> Quick Styles</span>
                <h2>Consistent marks, every time</h2>
                <p>
                  A ready-made palette, plus the NexaSecure brand colours, keeps arrows,
                  callouts and step numbers consistent across every capture.
                </p>
                <div className="theme-dots">
                  {themeColors.map((c) => (
                    <span key={c} className="theme-dot" style={{ background: c }} title={c} />
                  ))}
                  <span className="theme-dot brand" style={{ background: brand.blue }} title={brand.blue} />
                </div>
              </div>
              <div className="swatch-board">
                {quickStyles.map((c, i) => (
                  <div className="board-swatch" key={c} style={{ background: c, transitionDelay: `${i * 50}ms` }}>
                    <span>{c}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className={`library ${libraryRef.visible ? "in" : ""}`} ref={libraryRef.ref}>
              <div className="section-head">
                <h2>Your library, always one grab away</h2>
                <button className="ghost-btn" onClick={onOpenLibrary}><Icon.image size={16} /> Open library</button>
              </div>
              <div className="recent-grid">
                <button className="recent-card hero-thumb" onClick={onOpenEditor}>
                  <img src={thumb} alt="Last capture thumbnail" />
                  <div className="recent-meta"><strong>Last capture</strong><span>Ready to annotate</span></div>
                </button>
                {recent.map((r) => (
                  <button className="recent-card" key={r.title} onClick={onOpenEditor}>
                    <div className={`thumb-art ${r.tag.toLowerCase()}`}>
                      {r.tag === "Video" ? <Icon.play size={22} /> : <span>{r.tag}</span>}
                    </div>
                    <div className="recent-meta"><strong>{r.title}</strong><span>{r.meta}</span></div>
                  </button>
                ))}
              </div>
            </section>

            <section className={`platforms ${platformRef.visible ? "in" : ""}`} ref={platformRef.ref}>
              <div className="platform-card">
                <div className="platform-head">
                  <Icon.mac size={26} />
                  <Icon.win size={26} />
                </div>
                <h2>One codebase. Both desktops.</h2>
                <p>
                  NexaShot looks at home on both: inset traffic lights on macOS, caption buttons
                  on Windows. It installs from a <code>.dmg</code> or an <code>.exe</code>.
                </p>
                <div className="platform-tags">
                  <span className="tag">Electron 38</span>
                  <span className="tag">React 19</span>
                  <span className="tag">WebGL hero</span>
                  <span className="tag">PNG + clipboard</span>
                </div>
                <div className="cmd">
                  <code>npm run dist:mac</code>
                  <code>npm run dist:win</code>
                </div>
              </div>
            </section>

            <footer className="home-foot">
              <span className="foot-brand">NexaShot</span>
              <span>An app by NexaSecure Cloud and AI. Everything stays on your computer.</span>
            </footer>
          </div>
        </main>
      </div>
    </div>
  );
}
