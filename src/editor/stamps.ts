// NexaShot stamp library. Original artwork, drawn as small SVGs.
// `{c}` in a stamp's markup is replaced with the annotation's colour, so
// numbers, arrows and some labels follow the colour picked in Quick Styles.

export interface StampDef {
  id: string;
  label: string;
  category: StampCategory;
  /** viewBox width and height; labels are wider than they are tall. */
  vw: number;
  vh: number;
  svg: string;
}

export type StampCategory = "Marks" | "Numbers" | "Symbols" | "Arrows" | "Stars" | "Faces" | "Labels";
export const STAMP_CATEGORIES: StampCategory[] = ["Marks", "Numbers", "Symbols", "Arrows", "Stars", "Faces", "Labels"];

const FONT = "'Arial Black', 'Helvetica Neue', Arial, sans-serif";
const W = "#FFFFFF";
const shadow = `<ellipse cx="50" cy="94" rx="30" ry="3.5" fill="#000" opacity=".12"/>`;

const disc = (fill: string, inner: string) =>
  `${shadow}<circle cx="50" cy="48" r="42" fill="${fill}"/><circle cx="50" cy="48" r="42" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="2"/>${inner}`;

const number = (n: number): StampDef => ({
  id: `num-${n}`, label: `Number ${n}`, category: "Numbers", vw: 100, vh: 100,
  svg: disc("{c}", `<text x="50" y="50" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="50" font-weight="900" fill="${W}">${n}</text>`),
});

const letter = (ch: string): StampDef => ({
  id: `letter-${ch.toLowerCase()}`, label: `Letter ${ch}`, category: "Numbers", vw: 100, vh: 100,
  svg: `${shadow}<rect x="8" y="6" width="84" height="84" rx="20" fill="{c}"/><text x="50" y="50" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="50" font-weight="900" fill="${W}">${ch}</text>`,
});

const blockArrow = (id: string, label: string, rotate: number): StampDef => ({
  id, label, category: "Arrows", vw: 100, vh: 100,
  svg: `<g transform="rotate(${rotate} 50 50)"><path d="M12 38h44V18l34 32-34 32V62H12z" fill="{c}" stroke="#000" stroke-opacity=".15" stroke-width="2" stroke-linejoin="round"/></g>`,
});

const label = (id: string, text: string, color: string, rotate = -6): StampDef => ({
  id, label: text.charAt(0) + text.slice(1).toLowerCase(), category: "Labels", vw: 260, vh: 90,
  svg: `<g transform="rotate(${rotate} 130 45)">
    <rect x="10" y="12" width="240" height="66" rx="12" fill="${W}" fill-opacity=".85" stroke="${color}" stroke-width="7"/>
    <rect x="19" y="21" width="222" height="48" rx="7" fill="none" stroke="${color}" stroke-width="2.5"/>
    <text x="130" y="46" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="${text.length > 9 ? 27 : 34}" font-weight="900" letter-spacing="2" fill="${color}">${text}</text>
  </g>`,
});

const face = (id: string, labelText: string, mouth: string, eyes = `<circle cx="36" cy="40" r="6" fill="#3B2A10"/><circle cx="64" cy="40" r="6" fill="#3B2A10"/>`): StampDef => ({
  id, label: labelText, category: "Faces", vw: 100, vh: 100,
  svg: `${shadow}<circle cx="50" cy="48" r="42" fill="#FFC93C"/><circle cx="50" cy="48" r="42" fill="none" stroke="#C98A00" stroke-width="2.5"/>${eyes}${mouth}`,
});

const star = (fill: string, stroke: string, sw = 3) =>
  `<path d="M50 6l12.6 27.8 30.4 3.3-22.7 20.5 6.4 29.9L50 72.3 23.3 87.5l6.4-29.9L7 37.1l30.4-3.3z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;

export const STAMPS: StampDef[] = [
  // Marks
  { id: "check", label: "Check", category: "Marks", vw: 100, vh: 100, svg: disc("#2FB344", `<path d="M28 49l15 15 30-32" fill="none" stroke="${W}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`) },
  { id: "cross", label: "Cross", category: "Marks", vw: 100, vh: 100, svg: disc("#E5484D", `<path d="M33 31l34 34M67 31L33 65" stroke="${W}" stroke-width="11" stroke-linecap="round"/>`) },
  { id: "check-mark", label: "Tick", category: "Marks", vw: 100, vh: 100, svg: `<path d="M14 54l24 24 50-56" fill="none" stroke="#2FB344" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>` },
  { id: "cross-mark", label: "X", category: "Marks", vw: 100, vh: 100, svg: `<path d="M20 20l60 60M80 20L20 80" stroke="#E5484D" stroke-width="15" stroke-linecap="round"/>` },
  { id: "check-box", label: "Checked box", category: "Marks", vw: 100, vh: 100, svg: `<rect x="10" y="10" width="80" height="80" rx="14" fill="${W}" stroke="#2FB344" stroke-width="7"/><path d="M28 51l14 14 31-33" fill="none" stroke="#2FB344" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>` },
  { id: "cross-box", label: "Crossed box", category: "Marks", vw: 100, vh: 100, svg: `<rect x="10" y="10" width="80" height="80" rx="14" fill="${W}" stroke="#E5484D" stroke-width="7"/><path d="M33 33l34 34M67 33L33 67" stroke="#E5484D" stroke-width="10" stroke-linecap="round"/>` },

  // Numbers and letters
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(number),
  ...["A", "B", "C"].map(letter),

  // Symbols
  { id: "warning", label: "Warning", category: "Symbols", vw: 100, vh: 100, svg: `<path d="M50 8L94 86H6z" fill="#FFB020" stroke="#B57400" stroke-width="4" stroke-linejoin="round"/><path d="M50 34v26" stroke="#2A1D00" stroke-width="10" stroke-linecap="round"/><circle cx="50" cy="73" r="6" fill="#2A1D00"/>` },
  { id: "info", label: "Info", category: "Symbols", vw: 100, vh: 100, svg: disc("#1F7AE0", `<circle cx="50" cy="28" r="7" fill="${W}"/><path d="M50 43v29" stroke="${W}" stroke-width="11" stroke-linecap="round"/>`) },
  { id: "question", label: "Question", category: "Symbols", vw: 100, vh: 100, svg: disc("#7B4DD6", `<path d="M37 36a13 13 0 1 1 19 11.5c-4 2.2-6 4.5-6 9v3" fill="none" stroke="${W}" stroke-width="10" stroke-linecap="round"/><circle cx="50" cy="73" r="6" fill="${W}"/>`) },
  { id: "error", label: "Error", category: "Symbols", vw: 100, vh: 100, svg: disc("#E5484D", `<path d="M50 24v32" stroke="${W}" stroke-width="11" stroke-linecap="round"/><circle cx="50" cy="71" r="6.5" fill="${W}"/>`) },
  { id: "no", label: "Not allowed", category: "Symbols", vw: 100, vh: 100, svg: `${shadow}<circle cx="50" cy="48" r="38" fill="${W}" stroke="#E5484D" stroke-width="10"/><path d="M23 21l54 54" stroke="#E5484D" stroke-width="10"/>` },
  { id: "plus", label: "Plus", category: "Symbols", vw: 100, vh: 100, svg: disc("{c}", `<path d="M50 26v44M28 48h44" stroke="${W}" stroke-width="11" stroke-linecap="round"/>`) },
  { id: "minus", label: "Minus", category: "Symbols", vw: 100, vh: 100, svg: disc("{c}", `<path d="M28 48h44" stroke="${W}" stroke-width="11" stroke-linecap="round"/>`) },
  { id: "lock", label: "Lock", category: "Symbols", vw: 100, vh: 100, svg: `<path d="M32 44V32a18 18 0 0 1 36 0v12" fill="none" stroke="#5B6573" stroke-width="9"/><rect x="20" y="42" width="60" height="46" rx="10" fill="#FFB020" stroke="#B57400" stroke-width="3"/><circle cx="50" cy="62" r="6" fill="#5A3B00"/><path d="M50 64v11" stroke="#5A3B00" stroke-width="6" stroke-linecap="round"/>` },
  { id: "bulb", label: "Idea", category: "Symbols", vw: 100, vh: 100, svg: `<path d="M50 8a28 28 0 0 0-16 51c3 2.4 4.5 5 4.5 9h23c0-4 1.5-6.6 4.5-9A28 28 0 0 0 50 8z" fill="#FFD54A" stroke="#C98A00" stroke-width="3"/><rect x="38" y="70" width="24" height="9" rx="3" fill="#8A94A3"/><rect x="40" y="81" width="20" height="8" rx="3" fill="#6B7480"/>` },

  // Arrows and pointers
  blockArrow("arrow-right", "Arrow right", 0),
  blockArrow("arrow-down", "Arrow down", 90),
  blockArrow("arrow-left", "Arrow left", 180),
  blockArrow("arrow-up", "Arrow up", 270),
  { id: "pointer", label: "Pointer", category: "Arrows", vw: 100, vh: 100, svg: `<path d="M26 8v72l17-16 11 26 14-6-11-25h24z" fill="${W}" stroke="#14181D" stroke-width="5" stroke-linejoin="round"/>` },
  { id: "click", label: "Click", category: "Arrows", vw: 100, vh: 100, svg: `<path d="M38 30v62l15-14 10 22 12-5-10-22h21z" fill="${W}" stroke="#14181D" stroke-width="5" stroke-linejoin="round"/><path d="M30 22l-10-10M38 16V4M46 22l9-9M24 30H12" stroke="{c}" stroke-width="6" stroke-linecap="round"/>` },
  { id: "curved-arrow", label: "Curved arrow", category: "Arrows", vw: 100, vh: 100, svg: `<path d="M18 78C20 40 44 22 72 26" fill="none" stroke="{c}" stroke-width="11" stroke-linecap="round"/><path d="M62 8l26 20-30 14z" fill="{c}" stroke="{c}" stroke-width="3" stroke-linejoin="round"/>` },

  // Stars and favourites
  { id: "star", label: "Star", category: "Stars", vw: 100, vh: 100, svg: star("#FFC21A", "#C98A00") },
  { id: "star-outline", label: "Star outline", category: "Stars", vw: 100, vh: 100, svg: star("none", "{c}", 7) },
  { id: "heart", label: "Heart", category: "Stars", vw: 100, vh: 100, svg: `<path d="M50 88S10 62 10 34a20 20 0 0 1 40-6 20 20 0 0 1 40 6c0 28-40 54-40 54z" fill="#E5484D" stroke="#A8282C" stroke-width="3" stroke-linejoin="round"/>` },
  { id: "thumbs-up", label: "Thumbs up", category: "Stars", vw: 100, vh: 100, svg: `<rect x="10" y="44" width="18" height="44" rx="4" fill="{c}"/><path d="M34 46l16-30c8 0 11 6 9 14l-3 12h24c6 0 10 5 9 11l-5 26c-1 5-5 9-10 9H34z" fill="#FFC93C" stroke="#C98A00" stroke-width="3.5" stroke-linejoin="round"/>` },
  { id: "thumbs-down", label: "Thumbs down", category: "Stars", vw: 100, vh: 100, svg: `<g transform="rotate(180 50 52)"><rect x="10" y="44" width="18" height="44" rx="4" fill="{c}"/><path d="M34 46l16-30c8 0 11 6 9 14l-3 12h24c6 0 10 5 9 11l-5 26c-1 5-5 9-10 9H34z" fill="#FFC93C" stroke="#C98A00" stroke-width="3.5" stroke-linejoin="round"/></g>` },
  { id: "flag", label: "Flag", category: "Stars", vw: 100, vh: 100, svg: `<path d="M22 8v86" stroke="#4A5260" stroke-width="7" stroke-linecap="round"/><path d="M25 12h56l-12 18 12 18H25z" fill="{c}" stroke="#000" stroke-opacity=".15" stroke-width="2" stroke-linejoin="round"/>` },

  // Faces
  face("smile", "Happy", `<path d="M30 58c8 14 32 14 40 0" fill="none" stroke="#3B2A10" stroke-width="6" stroke-linecap="round"/>`),
  face("grin", "Grinning", `<path d="M27 54h46c0 16-10 24-23 24S27 70 27 54z" fill="#3B2A10"/><path d="M33 56h34v5H33z" fill="${W}"/>`),
  face("neutral", "Neutral", `<path d="M33 64h34" stroke="#3B2A10" stroke-width="6" stroke-linecap="round"/>`),
  face("sad", "Sad", `<path d="M30 70c8-14 32-14 40 0" fill="none" stroke="#3B2A10" stroke-width="6" stroke-linecap="round"/>`),
  face("wow", "Surprised", `<ellipse cx="50" cy="66" rx="9" ry="11" fill="#3B2A10"/>`, `<circle cx="36" cy="38" r="7" fill="#3B2A10"/><circle cx="64" cy="38" r="7" fill="#3B2A10"/>`),
  face("wink", "Wink", `<path d="M30 58c8 14 32 14 40 0" fill="none" stroke="#3B2A10" stroke-width="6" stroke-linecap="round"/>`, `<circle cx="36" cy="40" r="6" fill="#3B2A10"/><path d="M57 41h14" stroke="#3B2A10" stroke-width="5" stroke-linecap="round"/>`),

  // Labels
  label("label-approved", "APPROVED", "#1E9E3A"),
  label("label-draft", "DRAFT", "#6B7480"),
  label("label-confidential", "CONFIDENTIAL", "#D12C35"),
  label("label-rejected", "REJECTED", "#D12C35"),
  label("label-done", "DONE", "#1E9E3A"),
  label("label-new", "NEW", "#1F7AE0", 0),
  label("label-todo", "TO DO", "#C27A00", 0),
  label("label-review", "IN REVIEW", "#7B4DD6", 0),
];

const byId = new Map(STAMPS.map((s) => [s.id, s]));

export function getStamp(id: string | undefined): StampDef {
  return byId.get(id ?? "") ?? byId.get("check")!;
}

/** Markup for a stamp with its colour filled in (the inside of an <svg viewBox>). */
export function stampMarkup(def: StampDef, color: string) {
  return def.svg.split("{c}").join(color);
}

/** A standalone SVG document as a data URL, for drawing a stamp into a canvas. */
export function stampDataUrl(def: StampDef, color: string, w: number, h: number) {
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.max(1, Math.round(w))}" height="${Math.max(1, Math.round(h))}" viewBox="0 0 ${def.vw} ${def.vh}" preserveAspectRatio="xMidYMid meet">${stampMarkup(def, color)}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(doc)}`;
}
