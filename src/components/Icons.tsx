import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

const base = (size = 20) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none" as const,
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

export const Icon = {
  allInOne: (p: P) => (
    <svg {...base(p.size)} {...p}><rect x="3" y="3" width="12" height="12" rx="2.5" /><rect x="9" y="9" width="12" height="12" rx="2.5" /></svg>
  ),
  region: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" /><path d="M9 12h6" /></svg>
  ),
  window: (p: P) => (
    <svg {...base(p.size)} {...p}><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M3 9h18" /><circle cx="6.5" cy="6.6" r=".7" fill="currentColor" stroke="none" /></svg>
  ),
  fullscreen: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
  ),
  scrolling: (p: P) => (
    <svg {...base(p.size)} {...p}><rect x="5" y="3" width="14" height="18" rx="2.5" /><path d="M12 7v6M12 13l-2.2-2.2M12 13l2.2-2.2" /></svg>
  ),
  video: (p: P) => (
    <svg {...base(p.size)} {...p}><rect x="3" y="6" width="12" height="12" rx="2.5" /><path d="M15 11l5.5-3v8L15 13z" /></svg>
  ),
  grabText: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M4 7V4.8c0-.4.3-.8.8-.8H12M20 7V4.8c0-.4-.3-.8-.8-.8H15" /><path d="M8 20h8M12 4v16" /></svg>
  ),
  select: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M4 8V5.5C4 4.7 4.7 4 5.5 4H8M12 4h0M16 4h2.5c.8 0 1.5.7 1.5 1.5V8M20 12v0M20 16v2.5c0 .8-.7 1.5-1.5 1.5H16M12 20h0M8 20H5.5c-.8 0-1.5-.7-1.5-1.5V16M4 12v0" /></svg>
  ),
  move: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5" /></svg>
  ),
  arrow: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M5 19L19 5M19 5h-7M19 5v7" /></svg>
  ),
  line: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M5 19L19 5" /><circle cx="5" cy="19" r="1.6" /><circle cx="19" cy="5" r="1.6" /></svg>
  ),
  shape: (p: P) => (
    <svg {...base(p.size)} {...p}><rect x="3.5" y="3.5" width="9" height="9" rx="2" /><circle cx="16.5" cy="16.5" r="4.5" /></svg>
  ),
  callout: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M4 5.5h16v9.5H12l-4 3.5v-3.5H4z" /></svg>
  ),
  text: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M5 6V4.5h14V6M12 4.5V20M9 20h6" /></svg>
  ),
  blur: (p: P) => (
    <svg {...base(p.size)} {...p}><circle cx="9" cy="9" r="4" /><circle cx="15" cy="15" r="4" strokeDasharray="2 2" /><circle cx="15.5" cy="8" r="2" /><circle cx="8" cy="16" r="2" /></svg>
  ),
  highlight: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M4 20h6l9-9-4-4-9 9z" /><path d="M13 5l4 4" /><path d="M4 20l2-6" /></svg>
  ),
  stamp: (p: P) => (
    <svg {...base(p.size)} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M8 12.5l2.7 2.7L16.5 9" /></svg>
  ),
  step: (p: P) => (
    <svg {...base(p.size)} {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 8v8M9.5 13.5L12 16l2.5-2.5" /></svg>
  ),
  crop: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M6 3v15h15M3 6h15v15" /></svg>
  ),
  resize: (p: P) => (
    <svg {...base(p.size)} {...p}><rect x="3" y="3" width="12" height="12" rx="2" strokeDasharray="3 2" /><path d="M14 20l6-6M20 14v6h-6" /></svg>
  ),
  cutout: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" strokeDasharray="3 2" /><path d="M14.5 14.5l5 5M19.5 14.5l-5 5" /></svg>
  ),
  spotlight: (p: P) => (
    <svg {...base(p.size)} {...p}><circle cx="12" cy="11" r="4" /><path d="M12 3v2M12 17v2M4 11H2M22 11h-2M6.5 5.5L5 4M17.5 5.5L19 4M6.5 16.5L5 18M17.5 16.5L19 18" /></svg>
  ),
  magnify: (p: P) => (
    <svg {...base(p.size)} {...p}><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21M8 10.5h5M10.5 8v5" /></svg>
  ),
  eraser: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M8 20h12" /><path d="M4.5 15.5l7-7a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L13 20H8.5l-4-4a2 2 0 0 1 0-0.5z" /></svg>
  ),
  fill: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M5 12l7-7 7 7-7 7z" /><path d="M12 5v14" /><path d="M19.5 17c.8 1.2 1.5 2 1.5 2.8a1.6 1.6 0 0 1-3.2 0c0-.8.7-1.6 1.7-2.8z" /></svg>
  ),
  undo: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M9 7L4 12l5 5" /><path d="M4 12h9a6 6 0 0 1 6 6v1" /></svg>
  ),
  redo: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M15 7l5 5-5 5" /><path d="M20 12h-9a6 6 0 0 0-6 6v1" /></svg>
  ),
  save: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M5 3.5h10.5L20 8v12.5H5z" /><path d="M8.5 3.5v6h7v-6M8.5 20.5v-6h7v6" /></svg>
  ),
  copy: (p: P) => (
    <svg {...base(p.size)} {...p}><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" /></svg>
  ),
  share: (p: P) => (
    <svg {...base(p.size)} {...p}><circle cx="17" cy="6" r="2.6" /><circle cx="6.5" cy="12" r="2.6" /><circle cx="17" cy="18" r="2.6" /><path d="M8.8 10.7l5.9-3.3M8.8 13.3l5.9 3.3" /></svg>
  ),
  search: (p: P) => (
    <svg {...base(p.size)} {...p}><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21" /></svg>
  ),
  chevron: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M6 9l6 6 6-6" /></svg>
  ),
  plus: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M12 5v14M5 12h14" /></svg>
  ),
  grid: (p: P) => (
    <svg {...base(p.size)} {...p}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></svg>
  ),
  star: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M12 3.6l2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.8l5.9-.8z" /></svg>
  ),
  folder: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h6.5A1.5 1.5 0 0 1 19 10v8a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z" /></svg>
  ),
  trash: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M4.5 6.5h15M9 6.5V4.8c0-.7.5-1.3 1.2-1.3h3.6c.7 0 1.2.6 1.2 1.3v1.7M6.5 6.5l.9 12.2c.1.9.8 1.5 1.7 1.5h5.8c.9 0 1.6-.6 1.7-1.5l.9-12.2" /></svg>
  ),
  mac: (p: P) => (
    <svg {...base(p.size)} {...p}><rect x="2.5" y="4" width="19" height="13" rx="2" /><path d="M8 20h8M12 17v3" /></svg>
  ),
  win: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M3 5.6l8-1.1v7H3zM12 4.4l9-1.2v8.3h-9zM3 12.5h8v7L3 18.4zM12 12.5h9v8.3l-9-1.2z" /></svg>
  ),
  sparkle: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M18.5 16.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" /></svg>
  ),
  play: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M8 5.5l11 6.5-11 6.5z" /></svg>
  ),
  check: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M5 12.8l4.3 4.2L19 6.8" /></svg>
  ),
  close: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>
  ),
  minimize: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M5 12h14" /></svg>
  ),
  maximize: (p: P) => (
    <svg {...base(p.size)} {...p}><rect x="5" y="5" width="14" height="14" rx="1.5" /></svg>
  ),
  image: (p: P) => (
    <svg {...base(p.size)} {...p}><rect x="3" y="4" width="18" height="16" rx="2.5" /><circle cx="8.5" cy="9.5" r="1.6" /><path d="M3.5 17l5-4.5 4 3.5 3-2.5 5 4" /></svg>
  ),
  layers: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M12 3l9 5-9 5-9-5z" /><path d="M3 13l9 5 9-5" /></svg>
  ),
  keyboard: (p: P) => (
    <svg {...base(p.size)} {...p}><rect x="2.5" y="6" width="19" height="12" rx="2.5" /><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7.5 14h9" /></svg>
  ),
  info: (p: P) => (
    <svg {...base(p.size)} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 7.6v.2" /></svg>
  ),
  sliders: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M4 8h10M18 8h2M4 16h4M12 16h8" /><circle cx="16" cy="8" r="2.2" /><circle cx="10" cy="16" r="2.2" /></svg>
  ),
  list: (p: P) => (
    <svg {...base(p.size)} {...p}><line x1="8" y1="6" x2="16" y2="6" /><line x1="8" y1="12" x2="16" y2="12" /><line x1="8" y1="18" x2="16" y2="18" /><line x1="8" y1="18" x2="8" y2="18" /></svg>
  ),
  refresh: (p: P) => (
    <svg {...base(p.size)} {...p}><path d="M23 4v3.4c0 5.2-4.8 9.4-9.4 9.4-2.8 0-5.4-1.2-7.2-3.2M1 20v-3.4c0-5.2 4.8-9.4 9.4-9.4 2.8 0 5.4 1.2 7.2 3.2" /></svg>
  ),
} as const;

export type IconName = keyof typeof Icon;
