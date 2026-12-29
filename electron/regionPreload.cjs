const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("snapshotRegion", {
  onInit: (cb) => ipcRenderer.on("region:init", (_e, payload) => cb(payload)),
  onWindows: (cb) => ipcRenderer.on("region:windows", (_e, payload) => cb(payload)),
  hit: (point) => ipcRenderer.invoke("region:hit", point),
  done: (selection) => ipcRenderer.invoke("region:done", selection),
  cancel: () => ipcRenderer.send("region:cancel"),
});
