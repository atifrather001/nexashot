export type ToolId =
  | "move" | "arrow" | "line" | "shape" | "callout" | "text" | "blur"
  | "highlight" | "stamp" | "step" | "crop" | "resize" | "cutout"
  | "spotlight" | "magnify" | "eraser" | "fill"
  | "select" // marquee selection of the capture's pixels
  | "patch"; // a piece of the capture lifted out by the Selection tool (moved or copied)

export type ShapeKind = "rect" | "rounded" | "ellipse" | "triangle";

export interface SceneObject {
  id: string;
  tool: ToolId;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  fill: string;
  strokeWidth: number;
  opacity: number;
  rotation: number;
  shadow: boolean;
  dashed?: boolean;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  shape?: ShapeKind;
  blur?: number;
  stamp?: string;
  tx?: number; // callout tail tip, document pixels
  ty?: number;
  src?: string; // patch image (data URL)
}

export interface EditorDoc {
  name: string;
  width: number;
  height: number;
  image: string | null; // data URL of the captured base image
  objects: SceneObject[];
}

export interface CaptureSource {
  id: string;
  name: string;
  kind: "screen" | "window";
  thumbnail: string | null;
}

export interface ShortcutAction {
  id: string;
  label: string;
  accelerator: string;
  default: string;
  status: "ok" | "taken" | "off";
}
export interface ShortcutState {
  actions: ShortcutAction[];
  reserved: Record<string, string>;
  platform: string;
}

export interface TextGrabResult {
  ok: boolean;
  text?: string;
  lines?: Array<{ text: string; x: number; y: number; w: number; h: number }>;
  image?: string; // the grabbed area, when it came from a screen selection
  canceled?: boolean;
  error?: string;
}

export interface LibraryLocation {
  dir: string;
  defaultDir: string;
  isDefault: boolean;
  count: number;
  cloud: Array<{ service: string; root: string; dir: string }>;
}

export type ThemePref = "system" | "light" | "dark";

export interface UpdateState {
  status: "idle" | "checking" | "current" | "downloading" | "ready" | "error";
  current: string;
  text: string;
  button: string;
  action: "run" | "cancel" | "quit";
}

export interface SnapshotBridge {
  updates?: {
    get(): Promise<UpdateState>;
    act(action: UpdateState["action"]): void;
    onState(cb: (s: UpdateState) => void): () => void;
  };
  showAbout?(): void;
  shortcuts?: {
    get(): Promise<ShortcutState>;
    set(action: string, accelerator: string): Promise<{ ok: boolean; error?: string; state: ShortcutState }>;
    reset(): Promise<ShortcutState>;
    pause(paused: boolean): Promise<boolean>;
  };
  isDesktop: true;
  platform: string;
  captureDesktop(): Promise<CaptureSource[]>;
  captureGrab(sourceId: string): Promise<{ ok: boolean; thumbnail: string | null; name: string | null; size?: { width: number; height: number } }>;
  captureRegion(): Promise<{ ok: boolean; dataUrl?: string; name?: string; size?: { width: number; height: number }; canceled?: boolean; error?: "permission" | "no-image" }>;
  capturePermission(): Promise<{ status: string }>;
  openPermissionSettings(): Promise<{ opened: boolean }>;
  captureScrolling(): Promise<{ ok: boolean; dataUrl?: string; size?: { width: number; height: number }; frames?: number; canceled?: boolean; error?: string }>;
  captureText(): Promise<TextGrabResult>;
  recognizeText(dataUrl: string): Promise<TextGrabResult>;
  onTextResult?(cb: (r: TextGrabResult) => void): () => void;
  savePng(p: { dataUrl: string; suggestedName?: string }): Promise<{ saved: boolean; filePath?: string }>;
  copyImage(dataUrl: string): Promise<{ copied: boolean }>;
  reveal(target: string): Promise<{ revealed: boolean }>;
  appInfo(): Promise<{ platform: string; arch: string; version: string }>;
  libraryDir(): Promise<{ dir: string }>;
  libraryList(): Promise<Array<{ name: string; path: string; mtime: number; size: number }> | { error: string; dir: string }>;
  librarySave(p: { dataUrl: string; name?: string }): Promise<{ saved: boolean; filePath?: string; error?: string; copied?: boolean }>;
  getTheme?(): Promise<ThemePref>;
  setTheme?(theme: ThemePref): Promise<ThemePref>;
  getCopyAfterCapture?(): Promise<boolean>;
  setCopyAfterCapture?(on: boolean): Promise<boolean>;
  libraryOpenFolder(): Promise<{ opened: boolean; dir?: string }>;
  libraryLocation?(): Promise<LibraryLocation>;
  libraryChooseFolder?(): Promise<string | null>;
  librarySetLocation?(p: { dir: string | null; move: boolean }): Promise<{ ok: boolean; error?: string; moved?: number; failed?: number; location: LibraryLocation }>;
  onCaptureResult?(cb: (r: { dataUrl: string; name: string; copied?: boolean }) => void): () => void;
  windowControls: {
    minimize(): void;
    toggleMaximize(): void;
    close(): void;
  };
}

declare global {
  interface Window { snapshot?: SnapshotBridge }
  interface Navigator { userAgentData?: { platform?: string } }
}
