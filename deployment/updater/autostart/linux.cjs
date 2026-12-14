const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { safePath } = require("../protocol.cjs");

function unitQuote(value, environment = true) {
  if (/[\r\n\x00]/.test(value)) throw Error("AUTOSTART_PATH_UNSUPPORTED");
  const escaped = value
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("%", "%%");
  return (
    '"' + (environment ? escaped.replaceAll("$", () => "$$") : escaped) + '"'
  );
}
function definition(config, runtime, node = process.execPath) {
  const name = "tyravex-panel-updater-" + config.deploymentId + ".service";
  const body = `[Unit]\nDescription=Tyravex panel update executor ${config.deploymentId}\nAfter=network-online.target docker.service\nWants=network-online.target\nStartLimitIntervalSec=300\nStartLimitBurst=5\n\n[Service]\nType=simple\nUser=root\nWorkingDirectory=${unitQuote(config.directory, false)}\nExecStart=${[node, path.join(runtime, "deployment/updater/autostart/supervise.cjs"), path.join(config.hostRoot, "host.json")].map((value) => unitQuote(value)).join(" ")}\nRestart=on-failure\nRestartSec=15\nUMask=0077\nKillMode=control-group\nTimeoutStopSec=30\nStandardOutput=null\nStandardError=null\n\n[Install]\nWantedBy=multi-user.target\n`;
  return { name, body, file: path.join("/etc/systemd/system", name) };
}
function systemctl(args, execute = spawnSync) {
  const result = execute("systemctl", args, {
    encoding: "utf8",
    windowsHide: true,
    shell: false,
    timeout: 30000,
  });
  if (result.status !== 0) throw Error("AUTOSTART_SYSTEMD_COMMAND_FAILED");
  return result.stdout.trim();
}
function install(config, runtime, execute) {
  if (process.getuid?.() !== 0) throw Error("AUTOSTART_SYSTEMD_ROOT_REQUIRED");
  const unit = definition(config, runtime);
  fs.writeFileSync(safePath(unit.file), unit.body, { flag: "wx", mode: 0o600 });
  systemctl(["daemon-reload"], execute);
  systemctl(["enable", unit.name], execute);
  return { manager: "systemd", name: unit.name };
}
function manage(config, runtime, operation, execute) {
  if (!["start", "stop", "remove", "status"].includes(operation))
    throw Error("AUTOSTART_OPERATION_INVALID");
  const unit = definition(config, runtime);
  if (!fs.existsSync(unit.file)) {
    if (operation === "status") return {};
    throw Error("AUTOSTART_NOT_INSTALLED");
  }
  if (fs.readFileSync(safePath(unit.file), "utf8") !== unit.body)
    throw Error("AUTOSTART_UNIT_CHANGED");
  if (operation === "status") {
    const result = (execute || spawnSync)(
      "systemctl",
      ["show", unit.name, "--property=ActiveState,UnitFileState", "--no-pager"],
      { encoding: "utf8", timeout: 10000 },
    );
    if (result.status !== 0) throw Error("AUTOSTART_SYSTEMD_COMMAND_FAILED");
    return {
      installed: true,
      running: /^ActiveState=active$/m.test(result.stdout),
      enabled: /^UnitFileState=enabled$/m.test(result.stdout),
    };
  }
  if (process.getuid?.() !== 0) throw Error("AUTOSTART_SYSTEMD_ROOT_REQUIRED");
  if (operation === "remove") {
    systemctl(["disable", "--now", unit.name], execute);
    fs.unlinkSync(safePath(unit.file));
    systemctl(["daemon-reload"], execute);
  } else systemctl([operation, unit.name], execute);
  return { operation, manager: "systemd", name: unit.name };
}
module.exports = { definition, install, manage, unitQuote };
