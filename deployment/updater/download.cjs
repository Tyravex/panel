const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { verifyManifest } = require("./release-manifest.cjs");
const { safePath } = require("./protocol.cjs");
const hash = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const hosts = new Set([
  "github.com",
  "release-assets.githubusercontent.com",
  "objects.githubusercontent.com",
]);

async function fetchBytes(url, maximum, request = fetch, onProgress) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const target = new URL(url);
    if (
      target.protocol !== "https:" ||
      !hosts.has(target.hostname) ||
      target.username ||
      target.password ||
      target.port
    )
      throw Error("UPDATE_DOWNLOAD_SOURCE_INVALID");
    const response = await request(target, {
      redirect: "manual",
      signal: AbortSignal.timeout(120000),
      headers: {
        "User-Agent": "Tyravex-Panel-Updater",
        Accept: "application/octet-stream",
      },
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      url = new URL(response.headers.get("location"), target).href;
      continue;
    }
    if (!response.ok || !response.body)
      throw Error("UPDATE_RELEASE_ASSETS_UNAVAILABLE");
    const declared = Number(response.headers.get("content-length"));
    if (declared > maximum) {
      await response.body.cancel();
      throw Error("UPDATE_SIZE_LIMIT");
    }
    const reader = response.body.getReader(),
      chunks = [];
    let bytes = 0;
    let reportedAt = 0;
    try {
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        bytes += part.value.byteLength;
        if (bytes > maximum) {
          await reader.cancel();
          throw Error("UPDATE_SIZE_LIMIT");
        }
        chunks.push(part.value);
        if (onProgress && Date.now() - reportedAt >= 500) {
          reportedAt = Date.now();
          onProgress(bytes, maximum);
        }
      }
    } finally {
      reader.releaseLock();
    }
    onProgress?.(bytes, maximum);
    return Buffer.concat(chunks);
  }
  throw Error("UPDATE_DOWNLOAD_REDIRECT_LIMIT");
}
async function download(config, version, phase, options = {}) {
  const base = `https://github.com/Tyravex/panel/releases/download/v${version}/`;
  phase("VERIFYING");
  const [manifestBytes, signature] = await Promise.all([
    fetchBytes(base + "panel-manifest.json", 65536, options.request),
    fetchBytes(base + "panel-manifest.sig", 64, options.request),
  ]);
  const manifest = verifyManifest(manifestBytes, signature, config.publicKey);
  if (manifest.version !== version)
    throw Error("UPDATE_PACKAGE_VERSION_MISMATCH");
  const cache = path.join(config.hostRoot, "cache");
  fs.mkdirSync(cache, { recursive: true, mode: 0o700 });
  const target = safePath(
    path.join(cache, `${version}-${manifest.sha256.slice(0, 20)}`),
  );
  if (fs.existsSync(target)) {
    const archive = fs.readFileSync(
      safePath(path.join(target, "panel-update.zip")),
    );
    if (archive.length !== manifest.bytes || hash(archive) !== manifest.sha256)
      throw Error("UPDATE_CHECKSUM_INVALID");
    return { target, manifest };
  }
  const stat = fs.statfsSync(cache);
  if (
    Number(stat.bavail) * Number(stat.bsize) <
    manifest.bytes * 6 + 256 * 1024 ** 2
  )
    throw Error("UPDATE_DISK_SPACE_REQUIRED");
  phase("DOWNLOADING");
  const archive = await fetchBytes(
    base + "panel-update.zip",
    manifest.bytes,
    options.request,
    (bytesReceived, bytesTotal) =>
      phase("DOWNLOADING", { bytesReceived, bytesTotal }),
  );
  if (archive.length !== manifest.bytes || hash(archive) !== manifest.sha256)
    throw Error("UPDATE_CHECKSUM_INVALID");
  const temporary = target + "." + crypto.randomUUID() + ".partial";
  fs.mkdirSync(temporary, { mode: 0o700 });
  for (const [name, bytes] of [
    ["panel-manifest.json", manifestBytes],
    ["panel-manifest.sig", signature],
    ["panel-update.zip", archive],
  ])
    fs.writeFileSync(path.join(temporary, name), bytes, {
      flag: "wx",
      mode: 0o600,
    });
  fs.renameSync(temporary, target);
  return { target, manifest };
}
module.exports = { fetchBytes, download, hash };
