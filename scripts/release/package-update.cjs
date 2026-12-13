const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { createRequire } = require("node:module");
const {
  validateManifest,
  migrationChecksums,
} = require("../../deployment/updater/release-manifest.cjs");
const root = path.resolve(__dirname, "../..");
const hash = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

/** Package reviewed source and compiled output; private signing keys are operator inputs. */
async function packageUpdate({
  source = root,
  output,
  keyFile,
  rollbackCompatible = false,
  dependencyRoot = source,
}) {
  source = fs.realpathSync(source);
  const git = (args) =>
    execFileSync("git", ["-c", `safe.directory=${source}`, ...args], {
      cwd: source,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_DIR: path.join(source, ".git"),
        GIT_WORK_TREE: source,
        GIT_INDEX_FILE: path.join(source, ".git/index"),
        GIT_COMMON_DIR: path.join(source, ".git"),
      },
      stdio: ["ignore", "pipe", "ignore"],
    }).replace(/\r?\n$/, "");
  const commit = git(["rev-parse", "HEAD"]);
  const { parseBuildVersion } = require("./build-version.cjs");
  const release = parseBuildVersion(
    git(["describe", "--tags", "--exact-match", "HEAD"]),
  );
  if (!release || !/^[a-f0-9]{40,64}$/.test(commit))
    throw Error("UPDATE_TAGGED_SOURCE_REQUIRED");
  const allowedDirty = new Set([
    "apps/backend/src/modules/panel-updates/panel-build.ts",
    "apps/frontend/src/shared/config/panel-build.ts",
  ]);
  for (const line of git(["status", "--porcelain", "--untracked-files=normal"])
    .split("\n")
    .filter(Boolean))
    if (!allowedDirty.has(line.slice(3).replaceAll("\\", "/")))
      throw Error("UPDATE_CLEAN_SOURCE_REQUIRED");
  const build = require(
    path.join(
      source,
      "apps/backend/dist/src/modules/panel-updates/panel-build.js",
    ),
  ).PANEL_BUILD;
  if (
    build.version !== release.version ||
    build.commit !== commit ||
    build.channel !== release.channel
  )
    throw Error("UPDATE_BUILD_IDENTITY_MISMATCH");
  if (!output || !path.isAbsolute(output) || fs.existsSync(output))
    throw Error("UPDATE_NEW_OUTPUT_REQUIRED");
  const load = createRequire(
      path.join(dependencyRoot, "apps/backend/package.json"),
    ),
    JSZip = load("jszip"),
    zip = new JSZip();
  const allowed =
    /^(?:apps\/|packages\/|plugins\/|scripts\/|deployment\/|\.dockerignore$|package\.json$|pnpm-lock\.yaml$|pnpm-workspace\.yaml$|tsconfig(?:\.base)?\.json$|LICENSE$)/;
  const denied =
    /(?:^|\/)(?:\.env[^/]*|node_modules|\.git|local-data|coverage|\.aws|\.ssh|\.codex|\.agents)(?:\/|$)|^(?:apps\/backend\/storage|storage|backups|logs)(?:\/|$)|\.(?:key|pem|pfx|p12|log|tvxbackup|sqlite|tsbuildinfo)$/i;
  const put = (name) => {
    if (!allowed.test(name) || denied.test(name)) return;
    const file = path.join(source, ...name.split("/")),
      info = fs.lstatSync(file);
    if (!info.isFile() || info.isSymbolicLink())
      throw Error("UPDATE_SOURCE_LINK_REJECTED");
    zip.file(name, fs.readFileSync(file), {
      date: new Date("2000-01-01T00:00:00Z"),
    });
  };
  for (const name of git(["ls-files", "-z"]).split("\0").filter(Boolean))
    put(name);
  const addTree = (relative) => {
    const directory = path.join(source, relative);
    for (const name of fs.readdirSync(directory).sort()) {
      const item = path.join(relative, name),
        stat = fs.lstatSync(path.join(source, item));
      if (stat.isSymbolicLink()) throw Error("UPDATE_SOURCE_LINK_REJECTED");
      if (stat.isDirectory()) addTree(item);
      else put(item.split(path.sep).join("/"));
    }
  };
  for (const directory of [
    "apps/backend/dist",
    "apps/frontend/dist",
    "packages/types/dist",
  ])
    addTree(directory);
  const migrations = fs
    .readdirSync(path.join(source, "apps/backend/prisma/migrations"))
    .filter((name) => /^\d{14}_/.test(name))
    .sort()
    .map((name) => ({
      name,
      ...migrationChecksums(
        fs.readFileSync(
          path.join(
            source,
            "apps/backend/prisma/migrations",
            name,
            "migration.sql",
          ),
        ),
      ),
    }));
  const composition = JSON.parse(
    fs.readFileSync(
      path.join(source, "plugins/native-source.lock.json"),
      "utf8",
    ),
  );
  const nativePluginIds = Array.isArray(composition.plugins)
    ? composition.plugins.map((item) => item.id)
    : [];
  zip.file(
    "release.json",
    JSON.stringify({ version: release.version, commit }),
  );
  const bytes = await zip.generateAsync({
    type: "nodebuffer",
    platform: "UNIX",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  const manifest = validateManifest({
    format: "tyravex-panel-release",
    formatVersion: 2,
    version: release.version,
    commit,
    nodeMajor: 22,
    bytes: bytes.length,
    sha256: hash(bytes),
    migrations,
    nativePluginIds,
    nativePluginVersions: Object.fromEntries(
      composition.plugins.map((plugin) => [plugin.id, plugin.version]),
    ),
    pluginApiVersion: composition.pluginApiVersion,
    rollbackCompatible,
  });
  const keyInfo = fs.lstatSync(keyFile);
  if (
    !keyInfo.isFile() ||
    keyInfo.isSymbolicLink() ||
    keyInfo.size > 16384 ||
    (process.platform !== "win32" && keyInfo.mode & 0o077)
  )
    throw Error("UPDATE_SIGNING_KEY_NOT_PRIVATE");
  const key = crypto.createPrivateKey(fs.readFileSync(keyFile));
  if (key.asymmetricKeyType !== "ed25519")
    throw Error("UPDATE_SIGNATURE_INVALID");
  fs.mkdirSync(output, { mode: 0o700 });
  const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2) + "\n");
  fs.writeFileSync(path.join(output, "panel-update.zip"), bytes, {
    flag: "wx",
    mode: 0o600,
  });
  fs.writeFileSync(path.join(output, "panel-manifest.json"), manifestBytes, {
    flag: "wx",
    mode: 0o600,
  });
  fs.writeFileSync(
    path.join(output, "panel-manifest.sig"),
    crypto.sign(null, manifestBytes, key),
    { flag: "wx", mode: 0o600 },
  );
  const publicKey = crypto.createPublicKey(key);
  fs.writeFileSync(
    path.join(output, "panel-release-public.pem"),
    publicKey.export({ type: "spki", format: "pem" }),
    { flag: "wx", mode: 0o644 },
  );
  return {
    version: release.version,
    commit,
    sha256: manifest.sha256,
    publicKeyFingerprint: hash(
      publicKey.export({ type: "spki", format: "der" }),
    ),
  };
}
module.exports = { packageUpdate };
if (require.main === module) {
  const args = process.argv.slice(2),
    options = {};
  for (let i = 0; i < args.length; i += 2) {
    const field = {
      "--source": "source",
      "--output": "output",
      "--key-file": "keyFile",
    }[args[i]];
    if (!field || !args[i + 1] || options[field])
      throw Error("UPDATE_PACKAGE_ARGUMENTS_INVALID");
    options[field] = path.resolve(args[i + 1]);
  }
  packageUpdate(options).then(
    (result) => console.log(JSON.stringify(result)),
    (error) => {
      console.error(error.message);
      process.exitCode = 1;
    },
  );
}
