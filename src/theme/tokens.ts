// NexaShot design tokens. The UI accent follows NexaSecureAI (olive); the
// annotation palette is NexaShot's own.
export const brand = {
  // Default colour for new arrows, callouts and text: a clear blue that reads
  // well on most screenshots.
  blue: "#1F7AE0",
  blueHover: "#1A68C0",
  bluePressed: "#1658A3",
  blueTint: "#E9F2FD",
  blueSoft: "#CFE2FA",
} as const;

// NexaSecureAI brand colours (nexasecureai.com), offered as theme swatches.
export const themeColors = ["#6E8137", "#628D44", "#121721", "#A9BE5E"] as const;

// Extra row so the classic colours are always one click away.
export const extraColors = ["#FFEA00", "#FF9F1C", "#00B8D9", "#FF4FA3"] as const;

export const quickStyles = [
  "#E5484D", "#7B4DD6", "#1F7AE0", "#2FB344",
  "#FFD60A", "#F2811D", "#1E242C", "#FFFFFF",
] as const;

export const ui = {
  window: "#F4F6F8",
  chrome: "#FBFCFD",
  panel: "#FFFFFF",
  canvas: "#2B3138",
  canvasDeep: "#22272D",
  rail: "#F7F9FB",
  border: "#E2E7EC",
  borderStrong: "#CBD3DB",
  text: "#1F242B",
  textMuted: "#6B7480",
  textFaint: "#98A2AD",
  shadow: "0 1px 2px rgba(20,28,38,.06), 0 8px 24px rgba(20,28,38,.08)",
  shadowLg: "0 18px 60px rgba(16,24,34,.18)",
} as const;

export const fonts = {
  ui: '"Montserrat", "Helvetica Neue", Arial, sans-serif',
  display: '"Barlow Condensed", "Montserrat", sans-serif',
  canvas: '"Noto Sans", "Helvetica Neue", Arial, sans-serif',
} as const;

export const canvasFonts = [
  "Noto Sans",
  "Montserrat",
  "Barlow Condensed",
  "Noto Serif",
  "Caveat",
  "Cormorant Infant",
] as const;
