// Builds the macOS helpers as universal binaries. Needs Xcode's command line tools.
//   electron/bin/snapshot-ocr      Grab Text, from electron/ocr/mac-ocr.swift
//   electron/bin/snapshot-picker   window picker, from electron/picker/mac-picker.swift
// On other platforms it does nothing: Windows uses the .ps1 helpers.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

if (process.platform !== "darwin") { console.log("build-ocr: not macOS, skipping"); process.exit(0); }
const root = path.join(__dirname, "..");
const outDir = path.join(root, "electron", "bin");
fs.mkdirSync(outDir, { recursive: true });
for (const [source, name] of [["ocr/mac-ocr.swift", "snapshot-ocr"], ["picker/mac-picker.swift", "snapshot-picker"]]) {
  const src = path.join(root, "electron", source);
  const out = path.join(outDir, name);
  const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), `${name}-`));
  const parts = [];
  for (const arch of ["arm64", "x86_64"]) {
    const p = path.join(tmp, arch);
    execFileSync("xcrun", ["swiftc", "-O", "-target", `${arch}-apple-macos13.0`, src, "-o", p], { stdio: "inherit" });
    parts.push(p);
  }
  execFileSync("lipo", ["-create", ...parts, "-output", out], { stdio: "inherit" });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log("build-ocr: wrote", path.relative(root, out));
}
