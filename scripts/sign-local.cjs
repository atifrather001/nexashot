// electron-builder afterPack hook (macOS): sign NexaShot.app with the stable
// local "Snapshot Local Signing" certificate when it is in the keychain.
//
// Why: ad-hoc signatures change on every build, so macOS treats each update as
// a new app and drops its Screen Recording permission. A fixed certificate keeps
// the app's identity (its designated requirement) the same across builds.
//
// electron-builder only signs with trusted identities, and this self-signed
// certificate is not trusted system-wide, so the signing happens here instead.
// Without the certificate (another machine, CI) the build stays ad-hoc signed.
const { execFileSync } = require("node:child_process");
const path = require("node:path");

const IDENTITY = process.env.SNAPSHOT_SIGN_IDENTITY || "Snapshot Local Signing";

function hasIdentity() {
  try {
    const out = execFileSync("security", ["find-identity", "-p", "codesigning"], { encoding: "utf8" });
    return out.includes(`"${IDENTITY}"`);
  } catch {
    return false;
  }
}

// macOS ties Screen Recording permission to the bundle id + certificate, so
// changing either makes every user grant it again. Keep this id fixed.
const EXPECTED_APP_ID = "com.nexasecure.snapshot";

exports.default = async function afterPack(context) {
  const appId = context.packager.appInfo.id;
  if (appId !== EXPECTED_APP_ID) {
    throw new Error(`appId is "${appId}" but must stay "${EXPECTED_APP_ID}" (changing it resets Screen Recording permission for everyone). Update EXPECTED_APP_ID in scripts/sign-local.cjs only if you really mean to.`);
  }
  if (context.electronPlatformName !== "darwin") return;
  const appPath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  if (!hasIdentity()) {
    console.log(`  • sign-local: "${IDENTITY}" not in keychain, leaving ad-hoc signature`);
    return;
  }
  console.log(`  • sign-local: signing ${path.basename(appPath)} with "${IDENTITY}"`);
  // Loose helper executables (Grab Text, the window picker) aren't reached by
  // --deep, so sign them first; the app's seal then covers them.
  for (const name of ["snapshot-ocr", "snapshot-picker"]) {
    const helper = path.join(appPath, "Contents", "Resources", "app.asar.unpacked", "electron", "bin", name);
    if (require("node:fs").existsSync(helper)) {
      execFileSync("codesign", ["--force", "--sign", IDENTITY, helper], { stdio: "inherit" });
    }
  }
  execFileSync("codesign", ["--force", "--deep", "--sign", IDENTITY, appPath], { stdio: "inherit" });
  execFileSync("codesign", ["--verify", "--deep", "--strict", appPath], { stdio: "inherit" });
};
