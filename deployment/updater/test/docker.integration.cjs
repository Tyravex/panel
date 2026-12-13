const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const net = require("node:net");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { fixture } = require("./fixtures.cjs");
const { execute } = require("../runner.cjs");
const adapter = require("../adapters/docker.cjs");
const { health } = require("../commands.cjs");

const docker = (args) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
    timeout: 120000,
  }).trim();
const server = (version, commit) =>
  `require('node:http').createServer((req,res)=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({version:${JSON.stringify(version)},commit:${JSON.stringify(commit)},healthy:true}));}).listen(3000,'0.0.0.0');`;
async function freePort() {
  const socket = net.createServer();
  await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

test(
  "real Docker adapter switches signed releases, preserves data and rolls back an unhealthy candidate",
  { timeout: 240000 },
  async (t) => {
    if (process.env.TYRAVEX_TEST_UPDATER_DOCKER !== "1")
      throw Error("Explicit isolated Docker test opt-in is required");
    const project =
      "tyravex-update-test-" + crypto.randomBytes(5).toString("hex");
    const dockerfile =
      'FROM node:22-bookworm-slim\nWORKDIR /app\nCOPY fixture-server.cjs ./server.cjs\nCMD ["node","server.cjs"]\n';
    const cleanupFiles = [];
    const f = await fixture(
      { after: (cleanup) => cleanupFiles.push(cleanup) },
      {
        files: {
          "fixture-server.cjs": server("1.0.1", "b".repeat(40)),
          "deployment/docker/backend.Dockerfile": dockerfile,
          "deployment/docker/frontend.Dockerfile": dockerfile,
        },
      },
    );
    const config = {
      ...f.config,
      mode: "docker",
      project,
      composeFiles: ["compose.yml"],
      publicUrl: `http://127.0.0.1:${await freePort()}`,
    };
    const base = path.join(config.directory, "old");
    fs.mkdirSync(base);
    fs.writeFileSync(path.join(base, "Dockerfile"), dockerfile);
    fs.writeFileSync(
      path.join(base, "fixture-server.cjs"),
      server("1.0.0", "a".repeat(40)),
    );
    const oldImage = project + ":old";
    fs.writeFileSync(
      path.join(config.directory, ".env"),
      "TEST_SENTINEL=preserve\n",
      { mode: 0o600 },
    );
    fs.writeFileSync(
      path.join(config.directory, "compose.yml"),
      JSON.stringify({
        services: {
          backend: {
            image: oldImage,
            ports: [`127.0.0.1:${new URL(config.publicUrl).port}:3000`],
            volumes: ["data:/data"],
          },
          frontend: { image: oldImage },
          migrate: { image: oldImage, profiles: ["tools"] },
        },
        volumes: { data: {} },
      }),
    );
    const compose = adapter.compose(config, null);
    t.after(() => {
      assert.match(project, /^tyravex-update-test-[a-f0-9]{10}$/);
      docker([...compose, "down", "--volumes", "--remove-orphans"]);
      for (const image of [
        oldImage,
        `${project}-backend:update-${"b".repeat(20)}`,
        `${project}-frontend:update-${"b".repeat(20)}`,
      ]) {
        try {
          docker(["image", "rm", image]);
        } catch {
          /* A failed build might not create an image. */
        }
      }
      for (const cleanup of cleanupFiles) cleanup();
    });
    docker(["build", "-t", oldImage, base]);
    docker([...compose, "up", "-d", "--no-build", "backend", "frontend"]);
    await health(config, "1.0.0", "a".repeat(40), { timeout: 15000 });
    docker([
      ...compose,
      "exec",
      "-T",
      "backend",
      "node",
      "-e",
      "require('fs').writeFileSync('/data/sentinel','customer-data')",
    ]);
    const plan = (
      await execute(config, f.command("PLAN"), { request: f.request })
    ).result;
    const install = {
      ...f.command("INSTALL"),
      planId: plan.id,
      planHash: plan.planHash,
      backup: {
        id: crypto.randomUUID(),
        sha256: "c".repeat(64),
        verified: true,
      },
    };
    const result = await execute(config, install, {
      request: f.request,
      health: (c, v, commit) => health(c, v, commit, { timeout: 15000 }),
    });
    assert.equal(result.phase, "SUCCEEDED");
    await health(config, "1.0.1", "b".repeat(40), { timeout: 15000 });
    assert.equal(
      docker([
        ...compose,
        "exec",
        "-T",
        "backend",
        "node",
        "-e",
        "process.stdout.write(require('fs').readFileSync('/data/sentinel','utf8'))",
      ]),
      "customer-data",
    );
    assert.equal(
      fs.readFileSync(path.join(config.directory, ".env"), "utf8"),
      "TEST_SENTINEL=preserve\n",
    );
    // Reset only the fixture's code receipt to exercise the exact prior-image rollback.
    docker([...compose, "up", "-d", "--no-build", "backend", "frontend"]);
    fs.unlinkSync(path.join(config.hostRoot, "current.json"));
    const rollbackPlan = (
      await execute(config, f.command("PLAN"), { request: f.request })
    ).result;
    const rolled = await execute(
      config,
      {
        ...install,
        id: crypto.randomUUID(),
        planId: rollbackPlan.id,
        planHash: rollbackPlan.planHash,
      },
      {
        request: f.request,
        health: async (c, v, commit) => {
          if (v === "1.0.1") throw Error("UPDATE_HEALTH_FAILED");
          await health(c, v, commit, { timeout: 15000 });
        },
      },
    );
    assert.equal(rolled.phase, "ROLLED_BACK");
    assert.equal(
      docker([
        ...compose,
        "exec",
        "-T",
        "backend",
        "node",
        "-e",
        "process.stdout.write(require('fs').readFileSync('/data/sentinel','utf8'))",
      ]),
      "customer-data",
    );
  },
);
