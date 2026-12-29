const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { CANARY_COMMAND } = require("./helpers/canary-heartbeat.cjs");
const {
  dockerEnvironment,
} = require("../../installation/docker-environment.cjs");

test(
  "atomic canary timestamps remain complete during concurrent real container reads",
  {
    skip: process.env.TYRAVEX_TEST_CANARY_DOCKER_ACTIVE !== "1",
  },
  (t) => {
    const engine = process.env.TYRAVEX_TEST_CANARY_ENGINE;
    assert.match(
      engine || "",
      /^tyravex-agent-test-[a-f0-9]{12}-test-engine-1$/,
    );
    const project = engine.replace(/-test-engine-1$/, "");
    const docker = (args) =>
      spawnSync("docker", args, {
        encoding: "utf8",
        windowsHide: true,
        timeout: 90000,
        maxBuffer: 65536,
        env: dockerEnvironment(),
      });
    const owner = docker([
      "inspect",
      "--format",
      '{{index .Config.Labels "com.docker.compose.project"}}',
      engine,
    ]);
    assert.equal(owner.status, 0);
    assert.equal(owner.stdout.trim(), project);
    const name = `acceptance-heartbeat-check-${randomBytes(8).toString("hex")}`;
    t.after(() => {
      const inspected = docker([
        "exec",
        engine,
        "docker",
        "inspect",
        "--format",
        '{{index .Config.Labels "tyravex.acceptance.heartbeat"}}',
        name,
      ]);
      if (inspected.status === 0 && inspected.stdout.trim() === name) {
        assert.equal(
          docker(["exec", engine, "docker", "rm", "-f", name]).status,
          0,
        );
      }
    });
    const check = `set -eu
sh -ec "$1" &
writer=$!
trap 'kill "$writer" 2>/dev/null || true' EXIT
attempt=0
while [ ! -s /data/heartbeat ]; do
  attempt=$((attempt+1)); [ "$attempt" -lt 100 ] || exit 20
  sleep 0.01
done
i=0; empty=0; invalid=0; changes=0; previous=''
while [ "$i" -lt 10000 ]; do
  value=$(cat /data/heartbeat)
  case "$value" in '' ) empty=$((empty+1));; *[!0-9]* ) invalid=$((invalid+1));; esac
  if [ "$value" != "$previous" ]; then changes=$((changes+1)); previous=$value; fi
  i=$((i+1))
done
printf '{"reads":%s,"empty":%s,"invalid":%s,"changes":%s}\\n' "$i" "$empty" "$invalid" "$changes"
`;
    const result = docker([
      "exec",
      engine,
      "docker",
      "run",
      "--rm",
      "--pull",
      "never",
      "--name",
      name,
      "--label",
      `tyravex.acceptance.heartbeat=${name}`,
      "--network",
      "none",
      "--read-only",
      "--cap-drop",
      "ALL",
      "--memory",
      "64m",
      "--cpus",
      "0.5",
      "--pids-limit",
      "64",
      "--tmpfs",
      "/data:rw,nosuid,nodev,size=1m",
      "busybox:1.37",
      "sh",
      "-ec",
      check,
      "check",
      CANARY_COMMAND,
    ]);
    assert.equal(result.status, 0, "The isolated heartbeat reader failed");
    const value = JSON.parse(result.stdout);
    assert.equal(value.reads, 10000);
    assert.equal(value.empty, 0);
    assert.equal(value.invalid, 0);
    assert(
      value.changes > 1,
      "The reader must overlap multiple heartbeat publications",
    );
    t.diagnostic(JSON.stringify(value));
  },
);
