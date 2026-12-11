const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "../..");
function git(args) {
  try {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}
const candidate =
  process.env.PANEL_RELEASE_VERSION ||
  process.env.GITHUB_REF_NAME ||
  git(["describe", "--exact-match", "--tags", "HEAD"]);
const matched = /^v?((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/.exec(
  candidate,
);
const dirty = !!git(["status", "--porcelain", "--untracked-files=normal"]);
if (process.env.PANEL_RELEASE_VERSION && (!matched || dirty))
  throw new Error(
    "Release builds require a stable SemVer tag and a clean source checkout",
  );
const stable = !dirty && matched;
const commit = git(["rev-parse", "HEAD"]);
const build = {
  version: stable?.[1] || "development",
  commit: /^[a-f0-9]{40,64}$/.test(commit) ? commit : null,
  builtAt: stable ? new Date().toISOString() : null,
  channel: stable ? "stable" : "development",
};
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
