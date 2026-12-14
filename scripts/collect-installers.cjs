// electron-builder writes into release/unpacked.noindex/, a folder Spotlight
// and Launchpad skip, so the unpacked NexaShot.app copies it makes there never
// show up next to the one in Applications. This moves the installers it made
// (dmg, zip, exe, blockmap, update yml) up into release/, then removes the
// unpacked apps, so the only NexaShot.app on the Mac is the one in Applications
// (install from release/*.dmg, or set SNAPSHOT_KEEP_UNPACKED=1 to keep them).
const fs = require("fs");
const path = require("path");
const release = path.join(__dirname, "..", "release");
const out = path.join(release, "unpacked.noindex");
for (const name of fs.readdirSync(out)) {
  if (!/\.(dmg|zip|exe|blockmap|yml)$/.test(name) || name === "builder-debug.yml") continue;
  fs.renameSync(path.join(out, name), path.join(release, name));
  console.log(`  • release/${name}`);
}
if (!process.env.SNAPSHOT_KEEP_UNPACKED) {
  for (const name of ["mac", "mac-arm64", "mac-universal", "win-unpacked"]) {
    fs.rmSync(path.join(out, name), { recursive: true, force: true });
  }
}
