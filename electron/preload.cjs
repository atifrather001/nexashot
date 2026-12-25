const { contextBridge, ipcRenderer } = require("electron");

// Narrow, explicit bridge: capture + file/clipboard/library actions only.
contextBridge.exposeInMainWorld("snapshot", {
  isDesktop: true,
  platform: process.platform,
  captureDesktop: () => ipcRenderer.invoke("capture:desktop"),
  captureGrab: (sourceId) => ipcRenderer.invoke("capture:grab", sourceId),
  captureRegion: () => ipcRenderer.invoke("capture:region"),
  capturePermission: () => ipcRenderer.invoke("capture:permission"),
  openPermissionSettings: () => ipcRenderer.invoke("capture:openPermissionSettings"),
  captureScrolling: () => ipcRenderer.invoke("capture:scrolling"),
  captureText: () => ipcRenderer.invoke("capture:text"),
  recognizeText: (dataUrl) => ipcRenderer.invoke("text:recognize", dataUrl),
  onTextResult: (cb) => {
    const listener = (_e, payload) => cb(payload);
    ipcRenderer.on("text:result", listener);
    return () => ipcRenderer.removeListener("text:result", listener);
  },
  savePng: (payload) => ipcRenderer.invoke("file:savePng", payload),
  copyImage: (dataUrl) => ipcRenderer.invoke("clipboard:writeImage", dataUrl),
  reveal: (target) => ipcRenderer.invoke("shell:reveal", target),
  appInfo: () => ipcRenderer.invoke("app:platform"),
  libraryDir: () => ipcRenderer.invoke("library:dir"),
  libraryList: () => ipcRenderer.invoke("library:list"),
  librarySave: (payload) => ipcRenderer.invoke("library:save", payload),
  libraryOpenFolder: () => ipcRenderer.invoke("library:openFolder"),
  libraryLocation: () => ipcRenderer.invoke("library:location"),
  libraryChooseFolder: () => ipcRenderer.invoke("library:chooseFolder"),
  librarySetLocation: (payload) => ipcRenderer.invoke("library:setLocation", payload),
  getCopyAfterCapture: () => ipcRenderer.invoke("settings:copyAfterCapture"),
  setCopyAfterCapture: (on) => ipcRenderer.invoke("settings:setCopyAfterCapture", !!on),
  getTheme: () => ipcRenderer.invoke("settings:theme"),
  setTheme: (theme) => ipcRenderer.invoke("settings:setTheme", theme),
  showAbout: () => ipcRenderer.send("about:show"),
  shortcuts: {
    get: () => ipcRenderer.invoke("shortcuts:get"),
    set: (action, accelerator) => ipcRenderer.invoke("shortcuts:set", { action, accelerator }),
    reset: () => ipcRenderer.invoke("shortcuts:reset"),
    pause: (paused) => ipcRenderer.invoke("shortcuts:pause", paused),
  },
  updates: {
    get: () => ipcRenderer.invoke("updates:get"),
    act: (action) => ipcRenderer.send("updates:act", action),
    onState: (cb) => {
      const listener = (_e, state) => cb(state);
      ipcRenderer.on("updates:state", listener);
      return () => ipcRenderer.removeListener("updates:state", listener);
    },
  },
  onCaptureResult: (cb) => {
    const listener = (_e, payload) => cb(payload);
    ipcRenderer.on("capture:result", listener);
    return () => ipcRenderer.removeListener("capture:result", listener);
  },
  windowControls: {
    minimize: () => ipcRenderer.send("window:minimize"),
    toggleMaximize: () => ipcRenderer.send("window:toggleMaximize"),
    close: () => ipcRenderer.send("window:close"),
  },
});
