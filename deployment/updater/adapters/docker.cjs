const fs = require("node:fs");
const path = require("node:path");
const { safePath, writeJSON } = require("../protocol.cjs");
function compose(config, overlay) {
  return [
    "compose",
    "--project-name",
    config.project,
    "--env-file",
    path.join(config.directory, ".env"),
    ...[
      ...config.composeFiles.map((name) =>
        safePath(path.join(config.directory, name)),
      ),
      ...(overlay ? [safePath(overlay)] : []),
    ].flatMap((file) => ["-f", file]),
  ];
}
async function prepare(config, release, manifest, run, logFile) {
  const images = {
    backend: `${config.project}-backend:update-${manifest.commit.slice(0, 20)}`,
    frontend: `${config.project}-frontend:update-${manifest.commit.slice(0, 20)}`,
  };
  for (const name of ["backend", "frontend"])
    await run(
      "docker",
      [
        "build",
        "--file",
        path.join(release, `deployment/docker/${name}.Dockerfile`),
        "--tag",
        images[name],
        release,
      ],
      { cwd: config.directory, logFile },
    );
  const overlay = path.join(release, "compose.update.yml");
  if (!fs.existsSync(overlay))
    writeJSON(
      overlay,
      {
        services: {
          backend: { image: images.backend },
          frontend: { image: images.frontend },
          migrate: { image: images.backend },
        },
      },
      true,
    );
  await run("docker", [...compose(config, overlay), "config", "--quiet"], {
    cwd: config.directory,
    logFile,
  });
  return { overlay };
}
async function stop(config, state, run, logFile) {
  await run(
    "docker",
    [
      ...compose(config, state.overlay),
      "stop",
      "--timeout",
      "45",
      "backend",
      "frontend",
    ],
    { cwd: config.directory, logFile },
  );
}
async function migrate(config, prepared, run, logFile) {
  await run(
    "docker",
    [
      ...compose(config, prepared.overlay),
      "run",
      "--rm",
      "--no-deps",
      "migrate",
    ],
    { cwd: config.directory, logFile },
  );
}
async function start(config, prepared, run, logFile) {
  await run(
    "docker",
    [
      ...compose(config, prepared.overlay),
      "up",
      "-d",
      "--no-build",
      "--pull",
      "never",
      "--no-deps",
      "backend",
      "frontend",
    ],
    { cwd: config.directory, logFile },
  );
}
module.exports = { prepare, stop, migrate, start, compose };
