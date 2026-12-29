// NexaShot by NexaSecure Cloud and AI — Electron main process (macOS + Windows).
const { app, BrowserWindow, ipcMain, desktopCapturer, dialog, clipboard, ClipboardItem, nativeImage, shell, screen, systemPreferences, Tray, Menu, globalShortcut, nativeTheme, net } = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");
const os = require("node:os");
const { createUpdater } = require("./updates.cjs");
const { installerName } = require("./installers.cjs");
const { createPicker } = require("./picker/picker.cjs");

// --- Region selection ------------------------------------------------------
// Flow: hide NexaShot, freeze-frame the display under the cursor, show a
// full-screen overlay painted with that frame, let the user drag a rectangle or
// click a highlighted window or panel (see electron/picker), then crop the frozen frame in the main process and hand back a PNG.
let regionWindow = null;
let regionPending = null; // { resolve, image, display }
const picker = createPicker();

function screenPermission() {
  if (process.platform !== "darwin") return "granted";
  try { return systemPreferences.getMediaAccessStatus("screen"); } catch { return "unknown"; }
}

async function grabDisplay(display) {
  const scale = display.scaleFactor || 1;
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: {
      width: Math.round(display.size.width * scale),
      height: Math.round(display.size.height * scale),
    },
    fetchWindowIcons: false,
  });
  // Windows can leave display_id empty; fall back to the display's position in the list.
  const index = screen.getAllDisplays().findIndex((d) => d.id === display.id);
  const match = sources.find((s) => s.display_id && String(s.display_id) === String(display.id))
    || (index >= 0 && sources.length === screen.getAllDisplays().length ? sources[index] : null)
    || sources[0];
  if (!match || match.thumbnail.isEmpty()) return null;
  return match.thumbnail;
}

function finishRegion(result) {
  const pending = regionPending;
  regionPending = null;
  if (regionWindow && !regionWindow.isDestroyed()) regionWindow.destroy();
  regionWindow = null;
  if (pending) pending.resolve(result);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// opts.hint: text shown on the overlay. opts.keepHidden: leave NexaShot hidden
// after a successful selection (scrolling capture carries on without it).
async function startRegionCapture(opts = {}) {
  if (regionPending) finishRegion({ ok: false, canceled: true });

  if (screenPermission() === "denied" || screenPermission() === "restricted") {
    return { ok: false, error: "permission" };
  }

  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const hadMain = Boolean(mainWindow && mainWindow.isVisible());
  if (hadMain) { mainWindow.hide(); await wait(250); }
  const restore = () => { if (hadMain) showMainWindow(); };

  // Note where the windows are at the moment of the freeze-frame. Not awaited: the
  // overlay opens straight away and starts highlighting when the list arrives.
  const windows = picker.snapshot();
  let image = null;
  try { image = await grabDisplay(display); } catch (err) { image = null; }
  // The first getSources call is what makes macOS show its permission prompt.
  if (!image || screenPermission() !== "granted") {
    restore();
    return { ok: false, error: process.platform === "darwin" && screenPermission() !== "granted" ? "permission" : "no-image" };
  }

  return new Promise((done) => {
    const resolve = (result) => {
      if (!result.ok) restore();
      else if (!opts.keepHidden) { showMainWindow(); setTimeout(() => { void offerPanelPicking(); }, 1200); }
      done({ ...result, display, hadMain });
    };
    regionPending = { resolve, image, display };
    const { x, y, width, height } = display.bounds;
    regionWindow = new BrowserWindow({
      x, y, width, height,
      frame: false,
      transparent: false,
      backgroundColor: "#000000",
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      hasShadow: false,
      enableLargerThanScreen: true,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, "regionPreload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    regionWindow.setAlwaysOnTop(true, "screen-saver");
    if (isMac) regionWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    regionWindow.setBounds(display.bounds);
    regionWindow.on("closed", () => { regionWindow = null; if (regionPending) finishRegion({ ok: false, canceled: true }); });
    regionWindow.webContents.once("did-finish-load", () => {
      if (!regionWindow) return;
      regionWindow.webContents.send("region:init", { image: image.toDataURL(), hint: opts.hint || null });
      regionWindow.show();
      regionWindow.focus();
      const overlay = regionWindow;
      void windows.then((list) => {
        if (overlay.isDestroyed()) return;
        const cursor = screen.getCursorScreenPoint();
        const at = overlay.getBounds();
        overlay.webContents.send("region:windows", {
          windows: list.map((r) => toOverlay(overlay, r)),
          cursor: { x: cursor.x - at.x, y: cursor.y - at.y },
        });
      });
    });
    regionWindow.loadFile(path.join(__dirname, "regionOverlay.html"));
  });
}

// Once, after the first capture on a Mac: say that highlighting the panels inside
// a window needs Accessibility access. Whole windows and dragging work without it.
async function offerPanelPicking() {
  if (!isMac || loadSettings().askedAccessibility || systemPreferences.isTrustedAccessibilityClient(false)) return;
  if (!mainWindow || mainWindow.isDestroyed()) return;
  await saveSettings({ askedAccessibility: true });
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: "info",
    message: "Highlight the panels inside windows too?",
    detail: "NexaShot can highlight whole windows now. To pick the smaller panels inside them, turn on NexaShot in System Settings → Privacy & Security → Accessibility. It only reads where the panels are.",
    buttons: ["Turn On…", "Not Now"],
    cancelId: 1,
  });
  // Adds NexaShot to the Accessibility list and shows the macOS prompt that opens it.
  if (response === 0) systemPreferences.isTrustedAccessibilityClient(true);
}

// The picker speaks physical pixels on Windows and points on macOS; the overlay
// speaks its own CSS pixels.
function toOverlay(win, rect) {
  const r = process.platform === "win32" ? screen.screenToDipRect(null, rect) : rect;
  const at = win.getBounds();
  return { x: r.x - at.x, y: r.y - at.y, width: r.width, height: r.height };
}

ipcMain.handle("region:hit", async (_event, point) => {
  const win = regionWindow;
  if (!win || !point) return [];
  const at = win.getBounds();
  let p = { x: Math.round(at.x + point.x), y: Math.round(at.y + point.y) };
  if (process.platform === "win32") p = screen.dipToScreenPoint(p);
  const chain = await picker.hit(p.x, p.y);
  return win.isDestroyed() ? [] : chain.map((r) => toOverlay(win, r));
});

// Selection comes in window CSS pixels; the window may have been nudged by the
// OS (menu bar), so translate through its real bounds back to display space.
ipcMain.handle("region:done", (_event, sel) => {
  const pending = regionPending;
  if (!pending || !sel || !regionWindow) { finishRegion({ ok: false, canceled: true }); return; }
  const win = regionWindow.getBounds();
  const disp = pending.display.bounds;
  const size = pending.image.getSize();
  const fx = size.width / disp.width;
  const fy = size.height / disp.height;
  const left = Math.max(0, Math.round((win.x - disp.x + sel.x) * fx));
  const top = Math.max(0, Math.round((win.y - disp.y + sel.y) * fy));
  const width = Math.min(size.width - left, Math.round(sel.width * fx));
  const height = Math.min(size.height - top, Math.round(sel.height * fy));
  if (width < 2 || height < 2) { finishRegion({ ok: false, canceled: true }); return; }
  const cropped = pending.image.crop({ x: left, y: top, width, height });
  // The same area in screen points, for capture modes that keep watching it.
  const rect = {
    x: disp.x + left / fx, y: disp.y + top / fy, width: width / fx, height: height / fy,
  };
  finishRegion({ ok: true, dataUrl: cropped.toDataURL(), name: "Region Capture.png", size: { width, height }, rect });
});

ipcMain.on("region:cancel", () => finishRegion({ ok: false, canceled: true }));

ipcMain.handle("capture:permission", () => ({ status: screenPermission() }));
ipcMain.handle("capture:openPermissionSettings", async () => {
  if (isMac) await shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture");
  else await shell.openExternal("ms-settings:privacy");
  return { opened: true };
});

const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const isMac = process.platform === "darwin";

let mainWindow = null;

function createWindow() {
  const screenSize = screen.getPrimaryDisplay().workAreaSize;

  mainWindow = new BrowserWindow({
    width: Math.min(1440, screenSize.width - 40),
    height: Math.min(920, screenSize.height - 40),
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: windowBackground(),
    title: "NexaShot",
    // Platform chrome: inset traffic lights on macOS, our own caption buttons on Windows.
    titleBarStyle: isMac ? "hiddenInset" : "hidden",
    trafficLightPosition: isMac ? { x: 14, y: 16 } : undefined,
    frame: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const target = DEV_URL || `file://${path.join(__dirname, "..", "dist", "index.html")}`;
  mainWindow.loadURL(target);
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("close", (event) => {
    if (!isQuitting) { event.preventDefault(); mainWindow.hide(); }
  });
  mainWindow.on("closed", () => { mainWindow = null; });
}

let isQuitting = false;
let tray = null;

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) createWindow();
  else { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.show(); mainWindow.focus(); }
  if (isMac && app.dock) app.dock.show();
}

// Region capture started from the tray, menu or global shortcut: save it to the
// library, then open it in the editor.
async function captureRegionFromBackground() {
  const result = await startRegionCapture();
  if (result.ok && result.dataUrl) {
    const saved = await saveToLibrary(result.dataUrl, `NexaShot Region ${timestamp()}.png`);
    showMainWindow();
    const send = () => mainWindow.webContents.send("capture:result", { dataUrl: result.dataUrl, name: path.basename(saved.filePath || "Region Capture.png"), copied: !!saved.copied });
    if (mainWindow.webContents.isLoading()) mainWindow.webContents.once("did-finish-load", send); else send();
  } else if (result.error === "permission") {
    showMainWindow();
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: "warning",
      message: "NexaShot needs Screen Recording permission",
      detail: "Turn on NexaShot in System Settings → Privacy & Security → Screen & System Audio Recording, then quit and reopen NexaShot.",
      buttons: ["Open System Settings", "Cancel"],
    });
    if (response === 0) shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture");
  }
}

// --- About window ------------------------------------------------------------
let aboutWindow = null;
const pkg = require("../package.json");
const repoUrl = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url || "";
const bugsUrl = typeof pkg.bugs === "string" ? pkg.bugs : pkg.bugs?.url || "";

function osLabel() {
  const v = process.getSystemVersion();
  if (isMac) return `macOS ${v}`;
  if (process.platform === "win32") return `Windows ${v}`;
  return `${process.platform} ${v}`;
}

function showAbout() {
  if (aboutWindow && !aboutWindow.isDestroyed()) { aboutWindow.show(); aboutWindow.focus(); return; }
  aboutWindow = new BrowserWindow({
    width: 480, height: Math.min(740, screen.getPrimaryDisplay().workAreaSize.height), // scrolls on a short screen
    resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
    show: false, title: "About NexaShot", backgroundColor: "#0E131B",
    titleBarStyle: isMac ? "hiddenInset" : "default",
    trafficLightPosition: isMac ? { x: 14, y: 14 } : undefined,
    autoHideMenuBar: true,
    parent: mainWindow && mainWindow.isVisible() ? mainWindow : undefined,
    webPreferences: { preload: path.join(__dirname, "aboutPreload.cjs"), contextIsolation: true, nodeIntegration: false },
  });
  aboutWindow.setMenu(null);
  aboutWindow.loadFile(path.join(__dirname, "about.html"));
  aboutWindow.once("ready-to-show", () => aboutWindow.show());
  aboutWindow.on("closed", () => { aboutWindow = null; });
}

ipcMain.handle("about:info", () => ({
  name: "NexaShot",
  version: app.getVersion(),
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  node: process.versions.node,
  os: osLabel(),
  arch: process.arch,
  repoUrl: repoUrl.replace(/^git\+/, "").replace(/\.git$/, ""),
  bugsUrl,
}));

ipcMain.on("about:open", (_event, which) => {
  if (which === "repo" && repoUrl) shell.openExternal(repoUrl.replace(/^git\+/, "").replace(/\.git$/, ""));
  else if (which === "bugs" && bugsUrl) shell.openExternal(bugsUrl);
  else if (which === "licenses") {
    const candidates = [
      path.join(process.resourcesPath || "", "LICENSES.chromium.html"),
      path.join(path.dirname(process.execPath), "LICENSES.chromium.html"),
      path.join(__dirname, "..", "node_modules", "electron", "dist", "LICENSES.chromium.html"),
    ];
    const found = candidates.find((c) => { try { return require("node:fs").existsSync(c); } catch { return false; } });
    if (found) shell.openPath(found);
  }
});
ipcMain.on("about:copy", (_event, text) => { Promise.resolve(clipboard.writeText(String(text || ""))).catch(() => {}); });
ipcMain.on("about:close", () => aboutWindow?.close());
ipcMain.on("about:show", () => showAbout());

// --- Check for updates ----------------------------------------------------------
// The work is in updates.cjs. The update window (from the menus), the About
// window and Settings all show its state.
let updateWindow = null;
const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_FILE); // set by the portable .exe
const updater = createUpdater({
  appName: "NexaShot",
  version: app.getVersion(),
  repoUrl: repoUrl.replace(/^git\+/, "").replace(/\.git$/, ""),
  platform: process.platform,
  portable: isPortable,
  installerName: (version) => installerName(version, {
    platform: process.platform,
    // An Intel copy running on an Apple silicon Mac gets the Apple silicon build.
    arch: isMac && app.runningUnderARM64Translation ? "arm64" : process.arch,
    portable: isPortable,
  }),
  downloadsDir: () => app.getPath("downloads"),
  fetch: (url, init) => net.fetch(url, init),
  openPath: (file) => shell.openPath(file),
  reveal: (file) => shell.showItemInFolder(file),
  onState: (state) => {
    for (const w of [mainWindow, aboutWindow, updateWindow]) if (w && !w.isDestroyed()) w.webContents.send("updates:state", state);
  },
});
ipcMain.handle("updates:get", () => updater.state());
ipcMain.on("updates:act", (_event, action) => {
  if (action === "run") void updater.run();
  else if (action === "cancel") updater.cancel();
  else if (action === "quit") { isQuitting = true; app.quit(); }
});
ipcMain.on("updates:close", () => updateWindow?.close());
// From the menus: check right away and show the result in its own small window.
function checkForUpdates() {
  void updater.run();
  if (updateWindow && !updateWindow.isDestroyed()) { updateWindow.show(); updateWindow.focus(); return; }
  updateWindow = new BrowserWindow({
    width: 440, height: 210, useContentSize: true, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
    show: false, title: "Check for Updates", backgroundColor: nativeTheme.shouldUseDarkColors ? "#171B21" : "#F4F6F8",
    titleBarStyle: isMac ? "hiddenInset" : "default",
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "updatesPreload.cjs"), contextIsolation: true, nodeIntegration: false },
  });
  updateWindow.setMenu(null);
  updateWindow.loadFile(path.join(__dirname, "updates.html"));
  updateWindow.once("ready-to-show", () => { updateWindow.show(); updateWindow.focus(); });
  updateWindow.on("closed", () => { updateWindow = null; });
}

// --- Global capture shortcuts ---------------------------------------------------
// Work system-wide, even when NexaShot is hidden in the menu bar / tray.
// Defaults avoid the keys other capture apps use (Control+Shift+C and
// Shift+Command+O on Mac, Print Screen on Windows) so
// both apps can run side by side.
const SHORTCUT_ACTIONS = {
  allInOne: { label: "All-in-One (select an area)", run: () => captureRegionFromBackground() },
  fullscreen: { label: "Fullscreen", run: () => captureScreenFromBackground() },
  window: { label: "Front window", run: () => captureWindowFromBackground() },
  scrolling: { label: "Scrolling capture", run: () => captureScrollingFromBackground() },
  grabText: { label: "Grab text (copy text from the screen)", run: () => grabTextFromBackground() },
};
const DEFAULT_SHORTCUTS = {
  allInOne: "CommandOrControl+Shift+A",
  fullscreen: "CommandOrControl+Shift+Alt+F",
  window: "CommandOrControl+Shift+Alt+W",
  scrolling: "CommandOrControl+Shift+Alt+S",
  grabText: "CommandOrControl+Shift+Alt+T",
};
// Keys we refuse or warn about. Values are shown to the user.
const RESERVED_SHORTCUTS = {
  "Control+Shift+C": "another capture app (capture)",
  "Command+Shift+O": "another capture app (grab text)",
  "PrintScreen": "the Windows capture key",
  "Command+Shift+3": "macOS screenshot of the screen",
  "Command+Shift+4": "macOS screenshot of a selection",
  "Command+Shift+5": "macOS Screenshot app",
  "Command+Shift+6": "macOS Touch Bar screenshot",
  "Command+Space": "Spotlight",
  "Command+Tab": "macOS app switcher",
  "Command+Q": "Quit app", "Command+W": "Close window", "Command+C": "Copy", "Command+V": "Paste",
  "Command+X": "Cut", "Command+Z": "Undo", "Command+A": "Select all", "Command+S": "Save", "Command+H": "Hide app",
  "Control+C": "Copy", "Control+V": "Paste", "Control+X": "Cut", "Control+Z": "Undo", "Control+A": "Select all",
  "Control+S": "Save", "Alt+F4": "Close window", "Alt+Tab": "Window switcher",
  "Super+Shift+S": "Windows Snipping Tool", "Super+PrintScreen": "Windows screenshot to file",
  "Alt+PrintScreen": "Windows screenshot of the active window", "Control+PrintScreen": "screenshot tools",
};
let shortcuts = { ...DEFAULT_SHORTCUTS };
let shortcutStatus = {}; // action -> "ok" | "taken" | "off"

const shortcutsFile = () => path.join(app.getPath("userData"), "shortcuts.json");

// Normalise "CommandOrControl" to this platform's key so comparisons work.
function normAccel(a) {
  if (!a) return "";
  const parts = a.split("+").map((k) => (k === "CommandOrControl" || k === "CmdOrCtrl" ? (isMac ? "Command" : "Control") : k === "Cmd" ? "Command" : k === "Ctrl" ? "Control" : k === "Option" ? "Alt" : k));
  const order = ["Command", "Super", "Control", "Alt", "Shift"];
  const mods = order.filter((m) => parts.includes(m));
  const keys = parts.filter((k) => !order.includes(k));
  return [...mods, ...keys].join("+");
}

async function loadShortcuts() {
  try {
    const saved = JSON.parse(await fs.readFile(shortcutsFile(), "utf8"));
    for (const k of Object.keys(DEFAULT_SHORTCUTS)) if (k in saved) shortcuts[k] = saved[k] || "";
  } catch { /* first run: defaults */ }
}

async function saveShortcuts() {
  await fs.writeFile(shortcutsFile(), JSON.stringify(shortcuts, null, 2));
}

function registerShortcuts() {
  globalShortcut.unregisterAll();
  shortcutStatus = {};
  for (const [action, accel] of Object.entries(shortcuts)) {
    if (!accel) { shortcutStatus[action] = "off"; continue; }
    let ok = false;
    try { ok = globalShortcut.register(accel, () => { void SHORTCUT_ACTIONS[action].run(); }); } catch { ok = false; }
    shortcutStatus[action] = ok ? "ok" : "taken";
    if (!ok) console.warn(`Could not register ${accel} for ${action}; another app is using it.`);
  }
  buildAppMenu();
  if (tray) tray.setContextMenu(buildTrayMenu());
}

function shortcutState() {
  return {
    actions: Object.entries(SHORTCUT_ACTIONS).map(([id, a]) => ({
      id, label: a.label, accelerator: shortcuts[id] || "", default: DEFAULT_SHORTCUTS[id], status: shortcutStatus[id] || "off",
    })),
    reserved: RESERVED_SHORTCUTS,
    platform: process.platform,
  };
}

/** Why `accel` can't (or shouldn't) be used for `action`, or null if it's fine. */
function shortcutProblem(action, accel) {
  if (!accel) return null;
  const n = normAccel(accel);
  const parts = n.split("+");
  if (!parts.some((p) => ["Command", "Control", "Alt"].includes(p)) && !/^F\d+$|^PrintScreen$/.test(parts[parts.length - 1])) {
    return "Add Command, Control or Option so normal typing isn't captured.";
  }
  const reserved = Object.entries(RESERVED_SHORTCUTS).find(([k]) => normAccel(k) === n);
  if (reserved) return `Already used by ${reserved[1]}.`;
  const dup = Object.entries(shortcuts).find(([k, v]) => k !== action && v && normAccel(v) === n);
  if (dup) return `Already used for ${SHORTCUT_ACTIONS[dup[0]].label} in NexaShot.`;
  return null;
}

ipcMain.handle("shortcuts:get", () => shortcutState());
ipcMain.handle("shortcuts:set", async (_event, { action, accelerator }) => {
  if (!(action in SHORTCUT_ACTIONS)) return { ok: false, error: "Unknown action", state: shortcutState() };
  const problem = shortcutProblem(action, accelerator);
  if (problem) return { ok: false, error: problem, state: shortcutState() };
  const previous = shortcuts[action];
  shortcuts[action] = accelerator || "";
  registerShortcuts();
  if (accelerator && shortcutStatus[action] === "taken") {
    shortcuts[action] = previous;
    registerShortcuts();
    return { ok: false, error: "Another app is already using that shortcut.", state: shortcutState() };
  }
  await saveShortcuts();
  return { ok: true, state: shortcutState() };
});
ipcMain.handle("shortcuts:reset", async () => {
  shortcuts = { ...DEFAULT_SHORTCUTS };
  registerShortcuts();
  await saveShortcuts();
  return shortcutState();
});
// While the user is recording a new key, stop the old ones from firing.
ipcMain.handle("shortcuts:pause", (_event, paused) => { if (paused) globalShortcut.unregisterAll(); else registerShortcuts(); return true; });

// Fullscreen from anywhere: grab the display under the pointer.
async function captureScreenFromBackground() {
  if (screenPermission() === "denied" || screenPermission() === "restricted") return askPermission();
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const hadMain = Boolean(mainWindow && mainWindow.isVisible());
  if (hadMain) { mainWindow.hide(); await wait(300); }
  let image = null;
  try { image = await grabDisplay(display); } catch { image = null; }
  if (!image) { if (hadMain) showMainWindow(); return askPermission(); }
  await openCaptured(image.toDataURL(), `NexaShot Fullscreen ${timestamp()}.png`);
}

// Front window from anywhere: the topmost window that isn't NexaShot's.
async function captureWindowFromBackground() {
  if (screenPermission() === "denied" || screenPermission() === "restricted") return askPermission();
  const hadMain = Boolean(mainWindow && mainWindow.isVisible());
  if (hadMain) { mainWindow.hide(); await wait(300); }
  const displays = screen.getAllDisplays();
  const fullWidth = Math.round(Math.max(...displays.map((d) => d.size.width * (d.scaleFactor || 1))));
  const fullHeight = Math.round(Math.max(...displays.map((d) => d.size.height * (d.scaleFactor || 1))));
  let sources = [];
  try { sources = await desktopCapturer.getSources({ types: ["window"], thumbnailSize: { width: fullWidth, height: fullHeight }, fetchWindowIcons: false }); } catch { sources = []; }
  const own = ownSourceIds();
  const win = sources.find((s) => !own.has(s.id) && !s.thumbnail.isEmpty() && s.name);
  if (!win) { if (hadMain) showMainWindow(); return askPermission(); }
  await openCaptured(win.thumbnail.toDataURL(), `NexaShot Window ${timestamp()}.png`);
}

async function openCaptured(dataUrl, name) {
  const saved = await saveToLibrary(dataUrl, name);
  showMainWindow();
  const send = () => mainWindow.webContents.send("capture:result", { dataUrl, name: path.basename(saved.filePath || name), copied: !!saved.copied });
  if (mainWindow.webContents.isLoading()) mainWindow.webContents.once("did-finish-load", send); else send();
}

async function askPermission() {
  showMainWindow();
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: "warning",
    message: "NexaShot needs Screen Recording permission",
    detail: "Turn on NexaShot in System Settings → Privacy & Security → Screen & System Audio Recording, then quit and reopen NexaShot.",
    buttons: ["Open System Settings", "Cancel"],
  });
  if (response === 0) shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture");
}

function buildTrayMenu() {
  return Menu.buildFromTemplate([
    { label: "Capture Area (All-in-One)", accelerator: shortcuts.allInOne || undefined, click: () => { void captureRegionFromBackground(); } },
    { label: "Capture Fullscreen", accelerator: shortcuts.fullscreen || undefined, click: () => { void captureScreenFromBackground(); } },
    { label: "Capture Front Window", accelerator: shortcuts.window || undefined, click: () => { void captureWindowFromBackground(); } },
    { label: "Scrolling Capture", accelerator: shortcuts.scrolling || undefined, click: () => { void captureScrollingFromBackground(); } },
    { label: "Grab Text", accelerator: shortcuts.grabText || undefined, click: () => { void grabTextFromBackground(); } },
    { type: "separator" },
    { label: "Open NexaShot", click: showMainWindow },
    { label: "Open Captures Folder", click: async () => { const dir = await ensureLibraryDir(); shell.openPath(dir); } },
    { type: "separator" },
    { label: "Check for Updates…", click: checkForUpdates },
    { label: "About NexaShot", click: showAbout },
    { label: "Quit NexaShot", accelerator: "CommandOrControl+Q", click: () => { isQuitting = true; app.quit(); } },
  ]);
}

function createTray() {
  const icon = isMac
    ? nativeImage.createFromPath(path.join(__dirname, "assets", "trayTemplate.png"))
    : nativeImage.createFromPath(path.join(__dirname, "assets", "tray-win.png")).resize({ width: 16, height: 16 });
  if (isMac) icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip("NexaShot");
  tray.setContextMenu(buildTrayMenu());
  // Windows: a left click on the tray icon opens the app; the menu is on right click.
  if (!isMac) tray.on("click", showMainWindow);
}

function buildAppMenu() {
  const template = [
    ...(isMac ? [{
      label: app.name,
      submenu: [
        { label: "About NexaShot", click: showAbout },
        { label: "Check for Updates…", click: checkForUpdates }, { type: "separator" },
        { role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, { type: "separator" },
        { label: "Quit NexaShot", accelerator: "Command+Q", click: () => { isQuitting = true; app.quit(); } },
      ],
    }] : []),
    {
      label: "Capture",
      submenu: [
        { label: "Capture Area (All-in-One)", accelerator: shortcuts.allInOne || undefined, click: () => { void captureRegionFromBackground(); } },
        { label: "Capture Fullscreen", accelerator: shortcuts.fullscreen || undefined, click: () => { void captureScreenFromBackground(); } },
        { label: "Capture Front Window", accelerator: shortcuts.window || undefined, click: () => { void captureWindowFromBackground(); } },
        { label: "Scrolling Capture", accelerator: shortcuts.scrolling || undefined, click: () => { void captureScrollingFromBackground(); } },
        { label: "Grab Text", accelerator: shortcuts.grabText || undefined, click: () => { void grabTextFromBackground(); } },
        { label: "Open Captures Folder", click: async () => { const dir = await ensureLibraryDir(); shell.openPath(dir); } },
        ...(isMac ? [] : [{ type: "separator" }, { label: "Exit", click: () => { isQuitting = true; app.quit(); } }]),
      ],
    },
    { role: "editMenu" },
    { role: "viewMenu" },
    { role: "windowMenu" },
    ...(isMac ? [] : [{ label: "Help", submenu: [{ label: "Check for Updates…", click: checkForUpdates }, { label: "About NexaShot", click: showAbout }] }]),
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// Test hook: a separate profile lets a QA copy run beside an installed one.
if (process.env.SNAPSHOT_USER_DATA) app.setPath("userData", process.env.SNAPSHOT_USER_DATA);

// One copy only: launching again just brings the running one forward.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", showMainWindow);
  app.whenReady().then(() => {
    if (process.platform === "win32") app.setAppUserModelId("com.nexasecure.snapshot");
    applyTheme();
    buildAppMenu();
    createWindow();
    createTray();
    void loadShortcuts().then(registerShortcuts);
    setTimeout(() => picker.start(), 1500); // warm up, so the first capture can highlight at once
    app.on("activate", showMainWindow);
    // Test hook, like SNAPSHOT_USER_DATA: open the About window at launch.
    if (process.env.SNAPSHOT_OPEN_ABOUT) showAbout();
    // Test hook: run a shortcut's action as if its keys were pressed.
    const testAction = process.env.SNAPSHOT_RUN_SHORTCUT;
    if (testAction && SHORTCUT_ACTIONS[testAction]) setTimeout(() => { void SHORTCUT_ACTIONS[testAction].run(); }, 2500);
  });
}

app.on("before-quit", () => { isQuitting = true; });
app.on("will-quit", () => { globalShortcut.unregisterAll(); picker.stop(); });

ipcMain.on("window:minimize", () => mainWindow?.minimize());
ipcMain.on("window:toggleMaximize", () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.on("window:close", () => mainWindow?.close()); // hides to the tray

// Keep running in the menu bar / system tray when the window is closed.
app.on("window-all-closed", () => {});

// --- Screen capture -------------------------------------------------------
// Two-step grab: small thumbnails for the picker, then one full-resolution
// frame for the source the user chose (23 native-size PNGs would stall IPC).
// NexaShot's own windows must never be offered (or picked by All-in-One /
// Window): grabbing them just captures the capture dialog. Recent Electron on
// macOS also lists windows before screens, so screens are sorted back to the top.
function ownSourceIds() {
  const ids = new Set();
  for (const win of BrowserWindow.getAllWindows()) {
    try { if (!win.isDestroyed()) ids.add(win.getMediaSourceId()); } catch { /* ignore */ }
  }
  return ids;
}

function orderSources(sources) {
  const own = ownSourceIds();
  return sources
    .filter((s) => !own.has(s.id))
    .sort((a, b) => Number(b.id.startsWith("screen:")) - Number(a.id.startsWith("screen:")));
}

ipcMain.handle("capture:desktop", async () => {
  const sources = await desktopCapturer.getSources({
    types: ["screen", "window"],
    thumbnailSize: { width: 480, height: 300 },
    fetchWindowIcons: false,
  });

  return orderSources(sources).map((source) => ({
    id: source.id,
    name: source.name,
    displayId: source.display_id,
    kind: source.id.startsWith("screen:") ? "screen" : "window",
    thumbnail: source.thumbnail.isEmpty() ? null : source.thumbnail.toDataURL(),
  }));
});

ipcMain.handle("capture:grab", async (_event, sourceId) => {
  const isScreen = String(sourceId).startsWith("screen:");
  // Big enough for the largest display at native resolution.
  const displays = screen.getAllDisplays();
  const fullWidth = Math.round(Math.max(...displays.map((d) => d.size.width * (d.scaleFactor || 1))));
  const fullHeight = Math.round(Math.max(...displays.map((d) => d.size.height * (d.scaleFactor || 1))));

  // A full-screen grab must not include NexaShot's own window and dialog.
  const hadMain = Boolean(isScreen && mainWindow && mainWindow.isVisible());
  if (hadMain) { mainWindow.hide(); await wait(300); }
  try {
    const sources = await desktopCapturer.getSources({
      types: isScreen ? ["screen"] : ["window"],
      thumbnailSize: { width: fullWidth, height: fullHeight },
      fetchWindowIcons: false,
    });
    const match = sources.find((s) => s.id === sourceId);
    if (!match || match.thumbnail.isEmpty()) return { ok: false, thumbnail: null, name: null };
    return {
      ok: true,
      thumbnail: match.thumbnail.toDataURL(),
      name: match.name,
      size: match.thumbnail.getSize(),
    };
  } finally {
    if (hadMain) showMainWindow();
  }
});

// --- Region selection capture ----------------------------------------------
ipcMain.handle("capture:region", () => startRegionCapture());

// --- Scrolling capture -------------------------------------------------------
// The user drags around the part of a window that scrolls, then scrolls it
// with the wheel or trackpad. A small toolbar window watches that area through
// a live screen stream, matches each new frame against the last one to find how
// far the content moved, and stitches the new rows onto one tall image.
// NexaShot's own toolbar and outline are hidden from screen capture
// (setContentProtection), so they never end up in the picture.
let scrollSession = null; // { toolbar, border, resolve, rect, display }

async function screenSourceIdFor(display) {
  const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 1, height: 1 }, fetchWindowIcons: false });
  const index = screen.getAllDisplays().findIndex((d) => d.id === display.id);
  const match = sources.find((s) => s.display_id && String(s.display_id) === String(display.id))
    || (index >= 0 && sources.length === screen.getAllDisplays().length ? sources[index] : null)
    || sources[0];
  return match ? match.id : null;
}

function finishScrolling(result) {
  const session = scrollSession;
  scrollSession = null;
  try { globalShortcut.unregister("Escape"); } catch { /* not registered */ }
  if (!session) return;
  for (const w of [session.toolbar, session.border]) if (w && !w.isDestroyed()) w.destroy();
  session.resolve(result);
}

// Gold border with dark dashes that travel round it, as on the capture overlay
// (regionOverlay.html has the same strips). Only transforms animate, so it is cheap.
function marchingBorder(inset, thick) {
  const strip = (side, axis, back) => {
    const across = axis === "X";
    const place = across ? `left:${inset}px;right:${inset}px;height:${thick}px` : `top:${inset}px;bottom:${inset}px;width:${thick}px`;
    const run = across ? "inset:0 -24px" : "inset:-24px 0";
    return `<div style="position:fixed;overflow:hidden;${place};${side}:${inset}px"><div style="position:absolute;${run};background:repeating-linear-gradient(${across ? 90 : 180}deg,#FFC83D 0 15px,#1B1F27 15px 24px);animation:m${axis} .8s linear infinite${back ? " reverse" : ""}"></div></div>`;
  };
  return "<style>@keyframes mX{to{transform:translateX(24px)}}@keyframes mY{to{transform:translateY(24px)}}</style>"
    + strip("top", "X") + strip("right", "Y") + strip("bottom", "X", true) + strip("left", "Y", true);
}

const SCROLL_BAR = { width: 460, height: 58 };

async function startScrollingCapture() {
  if (scrollSession) finishScrolling({ ok: false, canceled: true });
  const region = await startRegionCapture({ hint: "Click the panel that scrolls, or drag around it", keepHidden: true });
  if (!region.ok || !region.rect) return region;
  const { display, rect, hadMain } = region;
  const sourceId = await screenSourceIdFor(display).catch(() => null);
  if (!sourceId) { if (hadMain) showMainWindow(); return { ok: false, error: "no-image" }; }

  return new Promise((done) => {
    const resolve = (result) => { if (!result.ok && hadMain) showMainWindow(); done(result); };
    const r = { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };

    // Glowing gold outline just outside the area, click-through.
    const pad = 30;
    const border = new BrowserWindow({
      x: r.x - pad, y: r.y - pad, width: r.width + pad * 2, height: r.height + pad * 2,
      frame: false, transparent: true, resizable: false, movable: false, focusable: false,
      skipTaskbar: true, hasShadow: false, show: false, enableLargerThanScreen: true,
      webPreferences: { contextIsolation: true, nodeIntegration: false },
    });
    border.setIgnoreMouseEvents(true);
    border.setContentProtection(true);
    border.setAlwaysOnTop(true, "screen-saver");
    if (isMac) border.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    border.loadURL("data:text/html," + encodeURIComponent(`<html><body style="margin:0;background:transparent;overflow:hidden"><style>@keyframes p{from{box-shadow:0 0 0 1px rgba(120,80,0,.55),0 0 10px 3px rgba(255,200,61,.85),0 0 22px 6px rgba(255,200,61,.35)}to{box-shadow:0 0 0 1px rgba(120,80,0,.55),0 0 16px 6px rgba(255,200,61,.95),0 0 30px 12px rgba(255,200,61,.5)}}</style><div style="position:fixed;inset:${pad - 6}px;animation:p 1.4s ease-in-out infinite alternate"></div>${marchingBorder(pad - 6, 6)}</body></html>`));
    border.once("ready-to-show", () => border.showInactive());

    // Toolbar: below the area if it fits, else above, else inside at the bottom.
    const work = display.workArea;
    const bw = SCROLL_BAR.width, bh = SCROLL_BAR.height;
    let bx = Math.round(Math.min(Math.max(work.x + 8, r.x + r.width / 2 - bw / 2), work.x + work.width - bw - 8));
    let by;
    if (r.y + r.height + pad + 10 + bh <= work.y + work.height) by = r.y + r.height + pad + 10;
    else if (r.y - pad - 10 - bh >= work.y) by = r.y - pad - 10 - bh;
    else by = r.y + r.height - bh - 16;
    const toolbar = new BrowserWindow({
      x: bx, y: by, width: bw, height: bh,
      frame: false, transparent: true, resizable: false, movable: true, minimizable: false, maximizable: false,
      fullscreenable: false, skipTaskbar: true, hasShadow: true, show: false,
      webPreferences: { preload: path.join(__dirname, "scrollPreload.cjs"), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    toolbar.setContentProtection(true);
    toolbar.setAlwaysOnTop(true, "screen-saver");
    if (isMac) toolbar.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    toolbar.on("closed", () => { if (scrollSession && scrollSession.toolbar === toolbar) finishScrolling({ ok: false, canceled: true }); });
    toolbar.webContents.once("did-finish-load", () => {
      toolbar.webContents.send("scroll:init", {
        sourceId,
        display: { bounds: display.bounds, scaleFactor: display.scaleFactor || 1 },
        rect: r,
        platform: process.platform,
      });
      // Don't take focus: the window being captured should keep it.
      toolbar.showInactive();
    });
    toolbar.loadFile(path.join(__dirname, "scrollCapture.html"));

    scrollSession = { toolbar, border, resolve, rect: r, display };
    try { globalShortcut.register("Escape", () => finishScrolling({ ok: false, canceled: true })); } catch { /* taken */ }
  });
}

ipcMain.handle("scroll:cursor", () => {
  if (!scrollSession) return null;
  const p = screen.getCursorScreenPoint();
  return { x: p.x - scrollSession.rect.x, y: p.y - scrollSession.rect.y };
});
ipcMain.on("scroll:done", (_event, payload) => {
  if (!payload || !payload.dataUrl) { finishScrolling({ ok: false, canceled: true }); return; }
  finishScrolling({ ok: true, dataUrl: payload.dataUrl, size: payload.size, frames: payload.frames, name: "Scrolling Capture.png" });
});
ipcMain.on("scroll:cancel", (_event, reason) => finishScrolling({ ok: false, canceled: !reason, error: reason || undefined }));

ipcMain.handle("capture:scrolling", async () => {
  const result = await startScrollingCapture();
  if (result.ok) showMainWindow();
  const { display: _d, hadMain: _h, ...rest } = result;
  return rest;
});

async function captureScrollingFromBackground() {
  const result = await startScrollingCapture();
  if (result.ok && result.dataUrl) return openCaptured(result.dataUrl, `NexaShot Scrolling ${timestamp()}.png`);
  if (result.error === "permission") return askPermission();
  if (result.error && result.error !== "no-image") {
    showMainWindow();
    dialog.showMessageBox(mainWindow, { type: "warning", message: "Scrolling capture stopped", detail: String(result.error) });
  }
}

// --- Text grab (OCR) -----------------------------------------------------------
// Reads text on the device: Apple's Vision framework through a small helper on
// macOS (electron/bin/snapshot-ocr, built from electron/ocr/mac-ocr.swift), and
// the OCR engine built into Windows 10/11 through PowerShell on Windows.
const { execFile } = require("node:child_process");

function unpacked(p) { return p.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`); }

async function recognizeText(dataUrl) {
  let image = nativeImage.createFromDataURL(dataUrl);
  if (image.isEmpty()) return { ok: false, error: "The image is empty." };
  // Small text reads better a bit bigger; Windows OCR also caps images at 10,000 px.
  let { width, height } = image.getSize();
  if (Math.max(width, height) < 1600) image = image.resize({ width: width * 2, height: height * 2, quality: "best" });
  ({ width, height } = image.getSize());
  if (Math.max(width, height) > 9800) {
    const f = 9800 / Math.max(width, height);
    image = image.resize({ width: Math.round(width * f), height: Math.round(height * f), quality: "best" });
  }
  const tmp = path.join(os.tmpdir(), `snapshot-ocr-${process.pid}-${Date.now()}.png`);
  await fs.writeFile(tmp, image.toPNG());
  try {
    let cmd, args;
    if (isMac) {
      cmd = unpacked(path.join(__dirname, "bin", "snapshot-ocr"));
      args = [tmp];
    } else if (process.platform === "win32") {
      cmd = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
      args = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", unpacked(path.join(__dirname, "ocr", "win-ocr.ps1")), "-Path", tmp];
    } else {
      return { ok: false, error: "Text grab works on macOS and Windows." };
    }
    const stdout = await new Promise((resolve, reject) => {
      execFile(cmd, args, { timeout: 60000, maxBuffer: 32 * 1024 * 1024, windowsHide: true, encoding: "utf8" }, (err, out, errOut) => {
        // The helpers print JSON even when they fail, so read it before giving up.
        if (out && out.trim().startsWith("{")) resolve(out);
        else reject(new Error((errOut || "").trim() || (err && err.message) || "Text recognition failed"));
      });
    });
    const parsed = JSON.parse(stdout.trim().replace(/^\uFEFF/, ""));
    if (!parsed.ok) return { ok: false, error: parsed.error || "Text recognition failed" };
    return { ok: true, text: String(parsed.text || ""), lines: parsed.lines || [] };
  } catch (err) {
    const msg = String(err && err.message || err);
    if (isMac && /Bad CPU|ENOENT|dyld|Symbol not found/i.test(msg)) return { ok: false, error: "Text grab needs macOS 13 (Ventura) or later." };
    return { ok: false, error: msg };
  } finally {
    fs.unlink(tmp).catch(() => {});
  }
}

ipcMain.handle("text:recognize", async (_event, dataUrl) => {
  const result = await recognizeText(dataUrl);
  if (result.ok && result.text) await clipboard.writeText(result.text);
  return result;
});

// Select an area, read its text, copy it to the clipboard.
async function grabText() {
  const region = await startRegionCapture({ hint: "Click a panel, or drag around the text you want to grab" });
  if (!region.ok || !region.dataUrl) return { ok: false, canceled: region.canceled, error: region.error };
  const result = await recognizeText(region.dataUrl);
  if (result.ok && result.text) await clipboard.writeText(result.text);
  return { ...result, image: region.dataUrl };
}

ipcMain.handle("capture:text", () => grabText());

async function grabTextFromBackground() {
  const result = await grabText();
  if (result.canceled && !result.error) return;
  if (result.error === "permission") return askPermission();
  showMainWindow();
  const send = () => mainWindow.webContents.send("text:result", result);
  if (mainWindow.webContents.isLoading()) mainWindow.webContents.once("did-finish-load", send); else send();
}

// --- File + clipboard IO --------------------------------------------------
ipcMain.handle("file:savePng", async (_event, { dataUrl, suggestedName }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: "Save Capture",
    defaultPath: suggestedName || "NexaShot Capture.png",
    filters: [{ name: "PNG Image", extensions: ["png"] }],
  });
  if (canceled || !filePath) return { saved: false };
  const base64 = String(dataUrl).replace(/^data:image\/\w+;base64,/, "");
  await fs.writeFile(filePath, Buffer.from(base64, "base64"));
  return { saved: true, filePath };
});

// Electron 45 dropped clipboard.writeImage; images now go through the async
// clipboard.write with a PNG ClipboardItem. Resolves true once it's on the
// clipboard, false if the data URL holds no image.
async function writeImageToClipboard(dataUrl) {
  const image = nativeImage.createFromDataURL(String(dataUrl));
  if (image.isEmpty()) return false;
  const png = image.toPNG();
  if (typeof clipboard.writeImage === "function") { clipboard.writeImage(image); return true; }
  await clipboard.write([new ClipboardItem({ "image/png": new Blob([png], { type: "image/png" }) })]);
  return true;
}

ipcMain.handle("clipboard:writeImage", async (_event, dataUrl) => {
  try { return { copied: await writeImageToClipboard(dataUrl) }; }
  catch (err) { console.error("NexaShot: copy image failed", err); return { copied: false, error: String(err) }; }
});

ipcMain.handle("shell:reveal", async (_event, target) => {
  if (target) shell.showItemInFolder(target);
  return { revealed: Boolean(target) };
});

ipcMain.handle("app:platform", () => ({
  platform: process.platform,
  arch: process.arch,
  version: app.getVersion(),
}));

// --- Library: auto-save captures --------------------------------------------

// NexaShot was called Snapshot before 1.9.0. Inside a parent folder, keep
// using an existing "Snapshot" folder so earlier captures stay in the Library;
// otherwise the folder is "NexaShot".
function libraryFolderIn(parent) {
  const fs = require("fs");
  const legacy = path.join(parent, "Snapshot");
  const current = path.join(parent, "NexaShot");
  try { if (!fs.existsSync(current) && fs.statSync(legacy).isDirectory()) return legacy; } catch { /* no legacy folder */ }
  return current;
}

function defaultLibraryDir() {
  // The system's Pictures folder: ~/Pictures on macOS, and on Windows the
  // user's Pictures library, which follows OneDrive if Pictures is backed up there.
  try { return libraryFolderIn(app.getPath("pictures")); } catch { /* fall through */ }
  return libraryFolderIn(path.join(os.homedir(), "Pictures"));
}

// Where the Library lives can be changed in Settings (for example a folder
// inside Google Drive, OneDrive or Dropbox, whose desktop app syncs it).
// Saved in userData/settings.json as { libraryDir }.
const settingsFile = () => path.join(app.getPath("userData"), "settings.json");
let appSettings = null;
function loadSettings() {
  if (appSettings) return appSettings;
  try { appSettings = JSON.parse(require("fs").readFileSync(settingsFile(), "utf8")) || {}; } catch { appSettings = {}; }
  return appSettings;
}
async function saveSettings(patch) {
  appSettings = { ...loadSettings(), ...patch };
  await fs.mkdir(path.dirname(settingsFile()), { recursive: true });
  await fs.writeFile(settingsFile(), JSON.stringify(appSettings, null, 2));
}

function getLibraryDir() {
  const custom = loadSettings().libraryDir;
  return typeof custom === "string" && path.isAbsolute(custom) ? custom : defaultLibraryDir();
}

// Cloud folders kept in sync by the providers' desktop apps.
function cloudFolders() {
  const home = os.homedir();
  const found = [];
  const add = (service, dir) => {
    if (!dir) return;
    try { if (!require("fs").statSync(dir).isDirectory()) return; } catch { return; }
    if (!found.some((f) => f.root === dir)) found.push({ service, root: dir, dir: libraryFolderIn(dir) });
  };
  const ls = (dir) => { try { return require("fs").readdirSync(dir); } catch { return []; } };
  if (isMac) {
    const cs = path.join(home, "Library", "CloudStorage");
    for (const name of ls(cs)) {
      const full = path.join(cs, name);
      if (name.startsWith("GoogleDrive")) {
        add("Google Drive", ls(full).includes("My Drive") ? path.join(full, "My Drive") : full);
      } else if (name.startsWith("OneDrive")) add(name === "OneDrive" || name === "OneDrive-Personal" ? "OneDrive" : `OneDrive – ${name.slice(9)}`, full);
      else if (name.startsWith("ProtonDrive")) add("Proton Drive", full);
      else if (name.startsWith("Dropbox")) add("Dropbox", full);
      else if (name.startsWith("Box")) add("Box", full);
    }
    add("iCloud Drive", path.join(home, "Library", "Mobile Documents", "com~apple~CloudDocs"));
    add("Dropbox", path.join(home, "Dropbox"));
  } else if (process.platform === "win32") {
    add("OneDrive", process.env.OneDriveConsumer || process.env.OneDrive);
    if (process.env.OneDriveCommercial && process.env.OneDriveCommercial !== process.env.OneDriveConsumer) add("OneDrive (work)", process.env.OneDriveCommercial);
    add("Dropbox", path.join(home, "Dropbox"));
    add("Google Drive", path.join(home, "Google Drive"));
    for (const letter of "GHIJKLMNOPQRSTUVWXYZDEF") add("Google Drive", `${letter}:\\My Drive`);
    add("iCloud Drive", path.join(home, "iCloudDrive"));
    add("Box", path.join(home, "Box"));
  }
  return found;
}

async function libraryLocation() {
  const dir = getLibraryDir();
  let count = 0;
  try { count = (await fs.readdir(dir)).filter((n) => /\.(png|jpe?g)$/i.test(n)).length; } catch { /* not there yet */ }
  return { dir, defaultDir: defaultLibraryDir(), isDefault: dir === defaultLibraryDir(), count, cloud: cloudFolders() };
}

// Move the captures (not other files) from one folder to another, never
// overwriting: a name that's taken gets " (2)" and so on.
async function moveCaptures(from, to) {
  let moved = 0, failed = 0;
  let names = [];
  try { names = (await fs.readdir(from)).filter((n) => /\.(png|jpe?g)$/i.test(n)); } catch { return { moved, failed }; }
  for (const name of names) {
    const src = path.join(from, name);
    let dest = path.join(to, name);
    const ext = path.extname(name), base = name.slice(0, -ext.length);
    for (let i = 2; require("fs").existsSync(dest); i++) dest = path.join(to, `${base} (${i})${ext}`);
    try {
      try { await fs.rename(src, dest); }
      catch (err) {
        if (err.code !== "EXDEV") throw err;
        await fs.copyFile(src, dest, require("fs").constants.COPYFILE_EXCL);
        const a = await fs.stat(src), b = await fs.stat(dest);
        if (a.size !== b.size) throw new Error("copy incomplete");
        await fs.unlink(src);
      }
      moved++;
    } catch { failed++; }
  }
  return { moved, failed };
}

ipcMain.handle("library:location", () => libraryLocation());

ipcMain.handle("library:chooseFolder", async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const r = await dialog.showOpenDialog(win, {
    title: "Choose where NexaShot keeps your captures",
    buttonLabel: "Use This Folder",
    defaultPath: getLibraryDir(),
    properties: ["openDirectory", "createDirectory", "promptToCreate"],
  });
  return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
});

ipcMain.handle("library:setLocation", async (_event, { dir, move }) => {
  const target = dir ? path.resolve(String(dir)) : defaultLibraryDir();
  const old = getLibraryDir();
  try {
    await fs.mkdir(target, { recursive: true });
    const probe = path.join(target, `.snapshot-write-test-${process.pid}`);
    await fs.writeFile(probe, "ok");
    await fs.unlink(probe);
  } catch (err) {
    return { ok: false, error: `NexaShot can't save to that folder: ${err.message || err}`, location: await libraryLocation() };
  }
  let result = { moved: 0, failed: 0 };
  if (move && path.resolve(old) !== target) result = await moveCaptures(old, target);
  await saveSettings({ libraryDir: target === defaultLibraryDir() ? null : target });
  return { ok: true, ...result, location: await libraryLocation() };
});

async function ensureLibraryDir() {
  const dir = getLibraryDir();
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

ipcMain.handle("library:dir", async () => {
  const dir = getLibraryDir();
  try { await fs.mkdir(dir, { recursive: true }); } catch { /* reported by library:list */ }
  return { dir };
});

// List the captures. Each file is checked on its own, so one file that can't
// be read (an iCloud/OneDrive file mid-sync, a cloud placeholder on Windows,
// which reports as a link rather than a file) no longer empties the whole list.
const CAPTURE_EXT = /\.(png|jpe?g)$/i;
async function listLibrary() {
  const dir = getLibraryDir();
  let names;
  try { names = await fs.readdir(dir); }
  catch (err) {
    if (err.code !== "ENOENT") throw err;
    await fs.mkdir(dir, { recursive: true });
    names = [];
  }
  const files = await Promise.all(names.filter((n) => CAPTURE_EXT.test(n) && !n.startsWith(".")).map(async (name) => {
    const fullPath = path.join(dir, name);
    try {
      const stat = await fs.stat(fullPath);
      return stat.isFile() ? { name, path: fullPath, mtime: stat.mtimeMs, size: stat.size } : null;
    } catch { return null; }
  }));
  return files.filter(Boolean).sort((a, b) => b.mtime - a.mtime);
}

ipcMain.handle("library:list", async () => {
  // A folder in a cloud drive can be briefly unavailable right after login;
  // try a few times before giving up.
  for (let attempt = 0; ; attempt++) {
    try { return await listLibrary(); }
    catch (err) {
      if (attempt >= 3) { console.error("NexaShot: library list failed", err); return { error: String(err.message || err), dir: getLibraryDir() }; }
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }
});

function timestamp() { return new Date().toISOString().slice(0, 19).replace(/:/g, "-"); }

// Every new capture also goes on the clipboard, ready to paste (Settings can
// turn this off). Only captures come through here, not files opened from the
// Library.
const copyAfterCapture = () => loadSettings().copyAfterCapture !== false;
async function copyCapture(dataUrl) {
  if (!copyAfterCapture()) return false;
  try { return await writeImageToClipboard(dataUrl); }
  catch (err) { console.error("NexaShot: copy after capture failed", err); return false; }
}
// Appearance: "system" (follow macOS / Windows), "light" or "dark". Setting
// nativeTheme.themeSource also flips prefers-color-scheme in every window, so
// the page follows it, and so do native menus and dialogs.
const THEMES = ["system", "light", "dark"];
const themePref = () => (THEMES.includes(loadSettings().theme) ? loadSettings().theme : "system");
function windowBackground() { return nativeTheme.shouldUseDarkColors ? "#111418" : "#f4f6f8"; }
function applyTheme() { nativeTheme.themeSource = themePref(); }
nativeTheme.on("updated", () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setBackgroundColor(windowBackground());
});
ipcMain.handle("settings:theme", () => themePref());
ipcMain.handle("settings:setTheme", async (_event, theme) => {
  if (!THEMES.includes(theme)) return themePref();
  await saveSettings({ theme });
  applyTheme();
  return themePref();
});

ipcMain.handle("settings:copyAfterCapture", () => copyAfterCapture());
ipcMain.handle("settings:setCopyAfterCapture", async (_event, on) => { await saveSettings({ copyAfterCapture: !!on }); return copyAfterCapture(); });

async function saveToLibrary(dataUrl, name) {
  try {
    const dir = await ensureLibraryDir();
    const fileName = name || `NexaShot Capture ${timestamp()}.png`;
    const filePath = path.join(dir, fileName);
    const base64 = String(dataUrl).replace(/^data:image\/\w+;base64,/, "");
    await fs.writeFile(filePath, Buffer.from(base64, "base64"));
    return { saved: true, filePath, copied: await copyCapture(dataUrl) };
  } catch (err) {
    // Couldn't save (e.g. a cloud folder that's offline): still copy it.
    return { saved: false, error: String(err), copied: await copyCapture(dataUrl) };
  }
}

ipcMain.handle("library:save", (_event, { dataUrl, name }) => saveToLibrary(dataUrl, name));

ipcMain.handle("library:openFolder", async () => {
  const dir = await ensureLibraryDir();
  await shell.openPath(dir);
  return { opened: true, dir };
});

// --- File + clipboard IO --------------------------------------------------
