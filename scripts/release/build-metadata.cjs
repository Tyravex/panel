const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { resolveBuildVersion } = require("./build-version.cjs");
const root = path.resolve(__dirname, "../..");
function git(args) {
  const environment = { ...process.env };
  for (const key of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR"])
    delete environment[key];
  try {
    return execFileSync("git", ["-c", `safe.directory=${root}`, ...args], {
      cwd: root,
      encoding: "utf8",
      env: environment,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}
const sourceStatus = git(["status", "--porcelain", "--untracked-files=normal"]);
const dirty = sourceStatus === null || sourceStatus !== "";
const build = resolveBuildVersion({
  explicitVersion: process.env.PANEL_RELEASE_VERSION,
  exactTag: git(["describe", "--exact-match", "--tags", "HEAD"]),
  githubRef: process.env.GITHUB_REF_NAME,
  githubRefType: process.env.GITHUB_REF_TYPE,
  commit: git(["rev-parse", "HEAD"]),
  dirty,
});
const literal = (value) => (value === null ? "null" : `'${value}'`);
const fields = Object.entries(build)
  .map(([key, value]) => `  ${key}: ${literal(value)},`)
  .join("\n");
for (const relative of [
  "apps/backend/src/modules/panel-updates/panel-build.ts",
  "apps/frontend/src/shared/config/panel-build.ts",
]) {
  fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  fs.writeFileSync(
    path.join(root, relative),
    `import type { PanelBuild } from '@shared/types';\n/** Build metadata generated once, never resolved during an HTTP request. */\nexport const PANEL_BUILD: PanelBuild = {\n${fields}\n};\n`,
  );
}
console.log(`Panel build: ${build.version} (${build.channel}).`);
