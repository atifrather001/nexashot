const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("snapshotAbout", {
  info: () => ipcRenderer.invoke("about:info"),
  open: (which) => ipcRenderer.send("about:open", which),
  copy: (text) => ipcRenderer.send("about:copy", text),
  updates: {
    get: () => ipcRenderer.invoke("updates:get"),
    act: (action) => ipcRenderer.send("updates:act", action),
    onState: (cb) => {
      const listener = (_e, state) => cb(state);
      ipcRenderer.on("updates:state", listener);
      return () => ipcRenderer.removeListener("updates:state", listener);
    },
  },
  close: () => ipcRenderer.send("about:close"),
});
