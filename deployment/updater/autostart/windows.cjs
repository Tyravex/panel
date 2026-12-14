const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { inheritedEnvironment } = require("../../native/environment.cjs");

const quote = (value) => "'" + value.replaceAll("'", "''") + "'";
function powershell(script, execute = spawnSync) {
  const result = execute(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-WindowStyle",
      "Hidden",
      "-InputFormat",
      "Text",
      "-OutputFormat",
      "Text",
      "-EncodedCommand",
      Buffer.from(
        "$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';" +
          script,
        "utf16le",
      ).toString("base64"),
    ],
    {
      // Let Windows PowerShell compute its own module paths instead of inheriting PS7's.
      env: inheritedEnvironment(),
      encoding: "utf8",
      windowsHide: true,
      shell: false,
      timeout: 30000,
    },
  );
  if (result.status !== 0) throw Error("AUTOSTART_TASK_COMMAND_FAILED");
  return result.stdout.trim();
}
function definition(config, runtime, node = process.execPath) {
  const launcher = path.join(config.hostRoot, "executor-launch.vbs");
  const script = path.join(
    runtime,
    "deployment/updater/autostart/supervise.cjs",
  );
  const file = path.join(config.hostRoot, "host.json");
  for (const value of [node, launcher, script, file])
    if (/[\r\n\x00"%]/.test(value)) throw Error("AUTOSTART_PATH_UNSUPPORTED");
  const command = [node, script, file]
    .map((value) => '"' + value + '"')
    .join(" ");
  return {
    name: "TyravexPanelUpdater-" + config.deploymentId,
    description: "Tyravex panel update executor " + config.deploymentId,
    launcher,
    executable: path.join(
      process.env.SystemRoot || "C:\\Windows",
      "System32",
      "wscript.exe",
    ),
    args: '//B //NoLogo "' + launcher + '"',
    body:
      'Option Explicit\r\nDim shell, result\r\nSet shell = CreateObject("WScript.Shell")\r\nresult = shell.Run("' +
      command.replaceAll('"', '""') +
      '", 0, True)\r\nWScript.Quit result\r\n',
  };
}
function install(config, runtime, execute) {
  const task = definition(config, runtime);
  if (fs.existsSync(task.launcher)) {
    if (fs.readFileSync(task.launcher, "utf16le") !== "\ufeff" + task.body)
      throw Error("AUTOSTART_LAUNCHER_CHANGED");
  } else
    fs.writeFileSync(task.launcher, "\ufeff" + task.body, {
      encoding: "utf16le",
      flag: "wx",
      mode: 0o600,
    });
  powershell(
    `if(Get-ScheduledTask -TaskName ${quote(task.name)} -ErrorAction SilentlyContinue){throw 'TASK_EXISTS'};$account=[Security.Principal.WindowsIdentity]::GetCurrent().Name;$action=New-ScheduledTaskAction -Execute ${quote(task.executable)} -Argument ${quote(task.args)} -WorkingDirectory ${quote(config.directory)};$trigger=New-ScheduledTaskTrigger -AtLogOn -User $account;$principal=New-ScheduledTaskPrincipal -UserId $account -LogonType Interactive -RunLevel Limited;$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -Hidden;Register-ScheduledTask -TaskName ${quote(task.name)} -Description ${quote(task.description)} -Action $action -Trigger $trigger -Principal $principal -Settings $settings | Out-Null`,
    execute,
  );
  return { manager: "windows-task", name: task.name };
}
function protect(config, execute) {
  const targets = [
    config.hostRoot,
    path.join(config.directory, "compose.updater.yml"),
  ].filter((file) => fs.existsSync(file));
  for (const target of targets) {
    powershell(
      `$target=${quote(target)};$item=Get-Item -LiteralPath $target;if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'LINK_REJECTED'};$sids=@([Security.Principal.WindowsIdentity]::GetCurrent().User,[Security.Principal.SecurityIdentifier]::new('S-1-5-18'),[Security.Principal.SecurityIdentifier]::new('S-1-5-32-544'));if($item.PSIsContainer){$acl=[Security.AccessControl.DirectorySecurity]::new();foreach($sid in $sids){$acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl',[Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit',[Security.AccessControl.PropagationFlags]::None,[Security.AccessControl.AccessControlType]::Allow))}}else{$acl=[Security.AccessControl.FileSecurity]::new();foreach($sid in $sids){$acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl',[Security.AccessControl.AccessControlType]::Allow))}};$acl.SetAccessRuleProtection($true,$false);if($item.PSIsContainer){[IO.Directory]::SetAccessControl($target,$acl)}else{[IO.File]::SetAccessControl($target,$acl)}`,
      execute,
    );
  }
}
function manage(config, runtime, operation, execute) {
  if (!["start", "stop", "remove", "status"].includes(operation))
    throw Error("AUTOSTART_OPERATION_INVALID");
  const task = definition(config, runtime);
  const lookup = `$task=Get-ScheduledTask -TaskName ${quote(task.name)} -ErrorAction SilentlyContinue;`;
  const guard = `if(!$task -or $task.Description -ne ${quote(task.description)} -or @($task.Actions).Count -ne 1 -or $task.Actions[0].Execute -ne ${quote(task.executable)} -or $task.Actions[0].Arguments -ne ${quote(task.args)}){throw 'TASK_IDENTITY_CHANGED'};`;
  if (operation === "status")
    return JSON.parse(
      powershell(
        lookup +
          `if(!$task){'{}'}else{${guard}$info=Get-ScheduledTaskInfo -TaskName ${quote(task.name)};@{installed=$true;running=($task.State -eq 'Running');enabled=($task.State -ne 'Disabled');lastResult=$info.LastTaskResult}|ConvertTo-Json -Compress}`,
        execute,
      ),
    );
  const action =
    operation === "start" ? "Start-ScheduledTask" : "Stop-ScheduledTask";
  powershell(
    lookup +
      guard +
      `${action} -TaskName ${quote(task.name)};` +
      (operation === "remove"
        ? `Unregister-ScheduledTask -TaskName ${quote(task.name)} -Confirm:$false`
        : ""),
    execute,
  );
  return { operation, manager: "windows-task", name: task.name };
}
module.exports = { definition, install, manage, powershell, protect };
