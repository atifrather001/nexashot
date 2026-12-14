// Stops a build while a NexaShot copy is running from the build output
// (release/unpacked.noindex): the build rewrites that copy's app.asar under it, and the running app then reads the
// wrong bytes for its pages (the About window showed the logo as text).
const { execSync } = require("child_process");
const path = require("path");
if (process.platform !== "darwin" || process.env.SNAPSHOT_FORCE_BUILD) process.exit(0);
const release = path.join(__dirname, "..", "release", "unpacked.noindex");
let ps = "";
try { ps = execSync("ps -axo pid=,command=", { encoding: "utf8" }); } catch { process.exit(0); }
const running = ps.split("\n").filter((l) => l.includes(release) && /NexaShot\.app\/Contents\/MacOS\/NexaShot(\s|$)/.test(l));
if (running.length) {
  console.error("NexaShot is running from release/unpacked.noindex (" + running.map((l) => l.trim().split(" ")[0]).join(", ") + "). Quit it first, or set SNAPSHOT_FORCE_BUILD=1.");
  process.exit(1);
}
