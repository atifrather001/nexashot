// Desktop-only: hover highlights windows and panels, the wheel changes level,
// a click captures the highlight, a drag still works, and the border moves.
// Starts its own copy of the app with throwaway settings, library and no
// clipboard use, so it doesn't touch yours. Run `npx vite build` first.
//   node scripts/electron-picker-flow.mjs [folder for screenshots]
// On a Mac the panel check needs Accessibility access for the app that is tested.
// Set NEXASHOT_EXE to test a packaged app instead of the source. On a Mac give the
// .app: it is opened the way Finder does, so macOS checks NexaShot's own permissions.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import puppeteer from "puppeteer-core";

const out = process.argv[2] || os.tmpdir();
const data = fs.mkdtempSync(path.join(os.tmpdir(), "nexashot-picker-"));
fs.mkdirSync(path.join(data, "library"));
fs.writeFileSync(path.join(data, "settings.json"), JSON.stringify({ libraryDir: path.join(data, "library"), copyAfterCapture: false, askedAccessibility: true }));
const packaged = process.env.NEXASHOT_EXE;
const env = { SNAPSHOT_USER_DATA: data, SNAPSHOT_OPEN_ABOUT: "1" };
const port = "--remote-debugging-port=9334";
const app = packaged?.endsWith(".app")
  ? spawn("open", ["-n", "-W", ...Object.entries(env).flatMap(([k, v]) => ["--env", `${k}=${v}`]), packaged, "--args", port], { stdio: "ignore" })
  : spawn(packaged || createRequire(import.meta.url)("electron"), [...(packaged ? [] : ["."]), port], { env: { ...process.env, ...env }, stdio: "ignore" });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
const check = (name, ok, detail) => { console.log(ok ? "ok  " : "FAIL", name, detail === undefined ? "" : JSON.stringify(detail)); if (!ok) failures.push(name); };

let browser;
try {
  for (let i = 0; !browser && i < 40; i++) { await wait(500); browser = await puppeteer.connect({ browserURL: "http://127.0.0.1:9334", defaultViewport: null }).catch(() => null); }
  const page = await (await browser.waitForTarget((t) => t.url().includes("dist/index.html"), { timeout: 15000 })).page();
  await page.waitForFunction(() => window.snapshot, { timeout: 15000 });
  await wait(5000); // the helper warms up

  const open = async () => {
    await page.evaluate(() => { window.__result = null; window.snapshot.captureRegion().then((r) => { window.__result = r; }); });
    const overlay = await (await browser.waitForTarget((t) => t.url().includes("regionOverlay.html"), { timeout: 15000 })).page();
    const t0 = Date.now();
    await overlay.waitForFunction(() => document.getElementById("frame").naturalWidth > 0 && windows, { timeout: 15000 });
    return { overlay, ready: Date.now() - t0 };
  };
  const result = async () => {
    await page.waitForFunction(() => window.__result, { timeout: 15000 });
    return page.evaluate(() => ({ ok: window.__result.ok, size: window.__result.size }));
  };
  const state = (o) => o.evaluate(() => ({ levels, level, dims: document.getElementById("dims").textContent, dpr: devicePixelRatio, w: innerWidth, h: innerHeight }));

  // The overlay is on the real screen, so ignore the real mouse while hovering.
  const moveTo = async (o, p) => {
    await o.evaluate((only) => {
      if (!window.__only) for (const type of ["mousemove", "mousedown", "mouseup"]) window.addEventListener(type, (e) => { if (e.clientX !== window.__only.x || e.clientY !== window.__only.y) e.stopImmediatePropagation(); }, true);
      window.__only = only;
    }, p);
    await o.mouse.move(p.x, p.y);
    await o.waitForFunction(() => !asking, { timeout: 6000 });
  };

  // 1. Hover each window in the middle, then use the wheel, then click.
  let { overlay, ready } = await open();
  const wins = await overlay.evaluate(() => windows);
  check("window list", wins.length > 0, { count: wins.length, ms: ready });
  const offset = () => overlay.evaluate(() => getComputedStyle(document.querySelector("#edge .t"), "::before").transform);
  const a = await offset(); await wait(130); const b = await offset();
  check("border moves", a !== b, [a, b]);
  let best = null;
  for (const w of wins.slice(0, 6)) {
    const p = { x: Math.round(w.x + w.width * 0.5), y: Math.round(w.y + w.height * 0.5) };
    await moveTo(overlay, p);
    const s = await state(overlay);
    if (!best || s.levels.length > best.levels.length) best = { ...s, p };
  }
  check("panels inside a window", best.levels.length >= 3, best.levels);
  await moveTo(overlay, best.p);
  await wait(200);
  await overlay.screenshot({ path: path.join(out, "picker-panel.png") });
  await overlay.mouse.wheel({ deltaY: -100 });
  await wait(200);
  const up = await state(overlay);
  check("wheel up picks the larger one", up.level === 1, up.dims);
  await moveTo(overlay, { x: best.p.x + 2, y: best.p.y + 1 });
  check("and keeps it while moving", (await state(overlay)).level >= 1);
  await overlay.screenshot({ path: path.join(out, "picker-parent.png") });
  const chosen = await overlay.evaluate(() => levels[level]);
  const dpr = up.dpr;
  await overlay.mouse.down(); await overlay.mouse.up().catch(() => {});
  let r = await result();
  check("click captures the highlight", r.ok && Math.abs(r.size.width - chosen.width * dpr) <= 2 && Math.abs(r.size.height - chosen.height * dpr) <= 2, { size: r.size, chosen });

  // 2. Dragging still draws a free area.
  await wait(500);
  ({ overlay } = await open());
  await overlay.mouse.move(100, 120); await overlay.mouse.down();
  await overlay.mouse.move(300, 250, { steps: 6 }); await overlay.mouse.move(500, 420, { steps: 6 });
  await overlay.screenshot({ path: path.join(out, "picker-drag.png") });
  await overlay.mouse.up().catch(() => {});
  r = await result();
  check("drag captures its own area", r.ok && Math.abs(r.size.width - 400 * dpr) <= 2 && Math.abs(r.size.height - 300 * dpr) <= 2, r.size);

  // 3. Esc cancels.
  await wait(500);
  ({ overlay } = await open());
  await overlay.keyboard.press("Escape").catch(() => {});
  check("Esc cancels", !(await result()).ok);
} catch (err) {
  check("ran to the end", false, String(err));
} finally {
  if (browser) await browser.close().catch(() => {});
  await wait(500);
  app.kill();
  await wait(500);
  try { fs.rmSync(data, { recursive: true, force: true }); } catch { /* still closing */ }
}
console.log(failures.length ? `${failures.length} failed` : "all passed");
process.exit(failures.length ? 1 : 0);
