// The installer file names in a NexaShot release, as set by "artifactName" in
// package.json. Change both together, or Check for Updates won't find the file.
function installerName(version, { platform, arch, portable }) {
  if (platform === "darwin") return `NexaShot-${version}-${arch === "arm64" ? "arm64" : "x64"}.dmg`;
  if (platform === "win32") return `NexaShot-${portable ? "Portable" : "Setup"}-${version}-x64.exe`;
  return null;
}

module.exports = { installerName };
