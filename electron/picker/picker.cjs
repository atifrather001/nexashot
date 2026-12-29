// Finds the windows and panels under the pointer for the capture overlay.
// One small helper process does the looking (win-picker.ps1 on Windows,
// electron/bin/snapshot-picker on macOS). It takes a couple of seconds to start
// on Windows, so main.cjs warms it up early. Everything here fails soft: with no
// helper, callers get empty lists and dragging a rectangle works as before.
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const unpacked = (p) => p.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);

function helperCommand() {
  if (process.platform === "win32") {
    return {
      cmd: path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
      args: ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", unpacked(path.join(__dirname, "win-picker.ps1"))],
    };
  }
  if (process.platform === "darwin") {
    const cmd = unpacked(path.join(__dirname, "..", "bin", "snapshot-picker"));
    return fs.existsSync(cmd) ? { cmd, args: [] } : null;
  }
  return null;
}

function createPicker() {
  let child = null;
  let nextId = 1;
  const waiting = new Map(); // id -> { settle, timer }

  function stop() {
    const c = child;
    child = null;
    for (const { settle, timer } of waiting.values()) { clearTimeout(timer); settle(null); }
    waiting.clear();
    if (c) { try { c.stdin.end(); c.kill(); } catch { /* already gone */ } }
  }

  function start() {
    if (child) return true;
    const helper = helperCommand();
    if (!helper) return false;
    const c = spawn(helper.cmd, helper.args, { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
    child = c;
    const gone = () => { if (child === c) stop(); };
    c.on("error", gone);
    c.on("exit", gone);
    c.stdin.on("error", gone);
    let buffer = "";
    c.stdout.setEncoding("utf8");
    c.stdout.on("data", (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, end).trim();
        buffer = buffer.slice(end + 1);
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        const entry = waiting.get(msg.id);
        if (!entry) continue;
        waiting.delete(msg.id);
        clearTimeout(entry.timer);
        entry.settle(msg);
      }
    });
    return true;
  }

  function ask(verb, rest, timeout) {
    if (!start()) return Promise.resolve(null);
    return new Promise((settle) => {
      const id = nextId++;
      // An app that never answers would jam the helper: drop it, the next ask starts a new one.
      const timer = setTimeout(stop, timeout);
      waiting.set(id, { settle, timer });
      child.stdin.write(`${verb} ${id}${rest}\n`);
    });
  }

  const rects = (list) => (Array.isArray(list) ? list : []).map(([x, y, width, height]) => ({ x, y, width, height }));

  return {
    start,
    stop,
    // Remember the windows on screen now, front to back.
    snapshot: async () => rects((await ask("snap", "", 12000))?.windows),
    // The remembered window under a point, then the panels inside it, largest first.
    hit: async (x, y) => rects((await ask("hit", ` ${Math.round(x)} ${Math.round(y)}`, 4000))?.chain),
  };
}

module.exports = { createPicker };
