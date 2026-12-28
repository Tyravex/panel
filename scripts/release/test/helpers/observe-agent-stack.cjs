const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const {
  observeDeployment,
  reportWriter,
} = require("../../../installation/test/soak-observer.cjs");
const {
  fixtureSession,
  memoryBytes,
} = require("../../../installation/test/observe-setup-deployment.cjs");

/** Observe the exact signed candidate with a real Agent; renewal never replays mutations. */
async function observeAgentStack(stack, nodeId, initialCanary, seconds) {
  assert.match(stack.project, /^tyravex-agent-test-[a-f0-9]{12}$/);
  const directory = path.join(stack.reportDirectory, "observation");
  const write = reportWriter(directory);
  const containers = ["backend", "frontend", "postgres", "redis"].map(
    (service) => {
      const id = stack.compose(["ps", "-q", service]);
      assert.match(id, /^[a-f0-9]{64}$/);
      assert.equal(
        stack.docker([
          "inspect",
          "--format",
          '{{index .Config.Labels "com.docker.compose.project"}}',
          id,
        ]),
        stack.project,
      );
      return { id, service };
    },
  );
  const session = fixtureSession(
    (route, init) =>
      fetch(stack.url + route, { ...init, signal: AbortSignal.timeout(20000) }),
    stack.ownerHeaders,
  );
  await session.refresh();
  let nodeMemoryBytes = 0;
  console.log(
    `Starting ${seconds}-second RC observation with real Agent and canary: ${directory}`,
  );
  return observeDeployment({
    seconds,
    shouldStop: () => fs.existsSync(path.join(directory, "stop")),
    record: (value) =>
      write({
        ...value,
        scope: stack.sourceOverlay.length
          ? "isolated_local_ownership_fix_candidate_agent_and_service_canary"
          : "isolated_signed_panel_agent_and_service_canary",
        sourceOverlay: stack.sourceOverlay,
        nodeMemoryBytes,
      }),
    sample: async () => {
      const health = await stack.raw("/status/health"),
        build = await stack.raw("/status/build");
      const node = await session.read(`/api/nodes/${nodeId}/agent-updates`);
      const services = await session.read("/api/services");
      const system = await health.json(),
        identity = await build.json(),
        agent = await node.json();
      assert.equal(health.status, 200);
      assert.equal(build.status, 200);
      assert.equal(node.status, 200);
      assert.equal(services.status, 200);
      await services.arrayBuffer();
      assert.equal(system.healthy, true);
      assert.equal(system.details.database.status, "ok");
      assert.equal(system.details.cache.status, "ok");
      assert.equal(identity.version, stack.manifest.version);
      assert.equal(identity.commit, stack.manifest.commit);
      assert.equal(agent.connected, true);
      assert.equal(agent.workerConnected, true);
      assert.equal(agent.currentVersion, "0.5.0-rc.1");
      const canary = JSON.parse(
        stack.engine(["docker", "inspect", "acceptance-canary"]),
      )[0];
      assert.deepEqual(
        {
          running: canary.State.Running,
          pid: canary.State.Pid,
          startedAt: canary.State.StartedAt,
          restartCount: canary.RestartCount,
        },
        initialCanary,
      );
      assert.equal(
        stack.engine([
          "docker",
          "exec",
          "acceptance-canary",
          "cat",
          "/data/marker",
        ]),
        "preserved",
      );
      const heartbeat = Number(
        stack.engine([
          "docker",
          "exec",
          "acceptance-canary",
          "cat",
          "/data/heartbeat",
        ]),
      );
      assert(
        Number.isFinite(heartbeat) &&
          Math.abs(Date.now() / 1000 - heartbeat) < 120,
        "Canary heartbeat is stale",
      );
      nodeMemoryBytes = memoryBytes(
        stack.docker([
          "stats",
          "--no-stream",
          "--format",
          "{{.MemUsage}}",
          stack.id(),
        ]),
      );
      return {
        healthy: true,
        build: identity,
        containers: containers.map(({ id, service }) => {
          const info = JSON.parse(stack.docker(["inspect", id]))[0];
          return {
            service,
            running: info.State.Running,
            restarts: info.RestartCount,
            memoryBytes: memoryBytes(
              stack.docker([
                "stats",
                "--no-stream",
                "--format",
                "{{.MemUsage}}",
                id,
              ]),
            ),
          };
        }),
      };
    },
  });
}
module.exports = { observeAgentStack };
