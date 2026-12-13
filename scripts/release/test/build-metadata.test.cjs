const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  parseBuildVersion,
  resolveBuildVersion,
} = require("../build-version.cjs");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const source = {
  commit: "a".repeat(40),
  dirty: false,
  now: () => new Date("2026-12-13T12:00:00Z"),
};

test("clean RC and stable sources retain distinct versions/channels", () => {
  assert.deepEqual(parseBuildVersion("v1.1.0-beta.2"), {
    version: "1.1.0-beta.2",
    channel: "prerelease",
  });
  assert.deepEqual(parseBuildVersion("v12.34.56-rc.10"), {
    version: "12.34.56-rc.10",
    channel: "prerelease",
  });
  assert.deepEqual(
    resolveBuildVersion({ ...source, exactTag: "v1.0.0-rc.1" }),
    {
      version: "1.0.0-rc.1",
      channel: "prerelease",
      commit: source.commit,
      builtAt: "2026-12-13T12:00:00.000Z",
    },
  );
  assert.equal(
    resolveBuildVersion({ ...source, exactTag: "v1.0.0" }).channel,
    "stable",
  );
});

test("a GitHub branch name cannot claim to be a release tag", () => {
  assert.equal(
    resolveBuildVersion({
      ...source,
      githubRef: "v1.0.0",
      githubRefType: "branch",
    }).channel,
    "development",
  );
  assert.equal(
    resolveBuildVersion({
      ...source,
      githubRef: "v1.0.0-rc.1",
      githubRefType: "tag",
    }).channel,
    "prerelease",
  );
  assert.equal(
    resolveBuildVersion({
      ...source,
      githubRef: "main",
      githubRefType: "branch",
      exactTag: "v1.0.0-rc.1",
    }).version,
    "1.0.0-rc.1",
  );
});

test("dirty, unversioned and Git-less source cannot impersonate a clean release", () => {
  for (const extra of [{ dirty: true }, { commit: "" }]) {
    const build = resolveBuildVersion({
      ...source,
      exactTag: "v1.0.0-rc.1",
      ...extra,
    });
    assert.equal(build.channel, "development");
    assert.equal(build.builtAt, null);
  }
  assert.equal(resolveBuildVersion(source).version, "development");
});

test("explicit release builds fail closed for invalid versions or unverifiable source", () => {
  assert.equal(
    resolveBuildVersion({ ...source, explicitVersion: "1.0.0-rc.1" }).channel,
    "prerelease",
  );
  for (const extra of [
    { dirty: true },
    { commit: "" },
    { explicitVersion: "latest" },
  ])
    assert.throws(
      () =>
        resolveBuildVersion({
          ...source,
          explicitVersion: "1.0.0-rc.1",
          ...extra,
        }),
      /clean Git source/,
    );
});

test("malformed or unsupported release identifiers are rejected", () => {
  for (const value of [
    "1.0.0-rc.01",
    "01.0.0",
    "1.0.0-alpha.1",
    "1.0.0-rc.",
    "../1.0.0",
    "1.0.0';x",
    null,
  ])
    assert.equal(parseBuildVersion(value), null);
});

test("the real generator writes matching RC identity and rejects a dirty explicit release before writes", (t) => {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), "tyravex-build-metadata-test-"),
  );
  t.after(() => {
    assert.equal(path.dirname(directory), path.resolve(os.tmpdir()));
    assert.ok(
      path.basename(directory).startsWith("tyravex-build-metadata-test-"),
    );
    assert.equal(fs.realpathSync(directory), directory);
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const scriptDirectory = path.join(directory, "scripts/release");
  fs.mkdirSync(scriptDirectory, { recursive: true });
  for (const name of ["build-version.cjs", "build-metadata.cjs"])
    fs.copyFileSync(
      path.join(__dirname, "..", name),
      path.join(scriptDirectory, name),
    );
  const targets = [
    "apps/backend/src/modules/panel-updates/panel-build.ts",
    "apps/frontend/src/shared/config/panel-build.ts",
  ];
  for (const target of targets) {
    fs.mkdirSync(path.dirname(path.join(directory, target)), {
      recursive: true,
    });
    fs.writeFileSync(path.join(directory, target), "// source placeholder\n");
  }
  const git = (...args) => {
    const result = spawnSync(
      "git",
      [
        "-c",
        `safe.directory=${directory}`,
        "-c",
        `core.hooksPath=${path.join(directory, "no-hooks")}`,
        "-c",
        "core.autocrlf=false",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "tag.gpgsign=false",
        "-c",
        "user.name=Metadata fixture",
        "-c",
        "user.email=metadata@test.invalid",
        ...args,
      ],
      {
        cwd: directory,
        encoding: "utf8",
        windowsHide: true,
        env: {
          ...process.env,
          GIT_DIR: path.join(directory, ".git"),
          GIT_WORK_TREE: directory,
          GIT_INDEX_FILE: path.join(directory, ".git/index"),
          GIT_COMMON_DIR: path.join(directory, ".git"),
        },
      },
    );
    assert.equal(result.status, 0, result.stderr);
  };
  git("init", "--quiet");
  git("add", ".");
  git("commit", "--quiet", "-m", "metadata fixture");
  git("tag", "v1.0.0-rc.1");
  const run = (explicitVersion = "") =>
    spawnSync(
      process.execPath,
      [path.join(scriptDirectory, "build-metadata.cjs")],
      {
        cwd: directory,
        encoding: "utf8",
        windowsHide: true,
        env: {
          ...process.env,
          PANEL_RELEASE_VERSION: explicitVersion,
          GITHUB_REF_NAME: "main",
          GITHUB_REF_TYPE: "branch",
          GIT_DIR: path.join(directory, "unrelated-git-directory"),
        },
      },
    );
  const built = run();
  assert.equal(built.status, 0, built.stderr);
  const contents = targets.map((target) =>
    fs.readFileSync(path.join(directory, target), "utf8"),
  );
  assert.equal(contents[0], contents[1]);
  assert.match(contents[0], /version: '1\.0\.0-rc\.1'/);
  assert.match(contents[0], /channel: 'prerelease'/);
  assert.match(contents[0], /commit: '[a-f0-9]{40}'/);
  assert.notEqual(run("1.0.0-rc.1").status, 0);
  for (const [index, target] of targets.entries())
    assert.equal(
      fs.readFileSync(path.join(directory, target), "utf8"),
      contents[index],
    );
});
