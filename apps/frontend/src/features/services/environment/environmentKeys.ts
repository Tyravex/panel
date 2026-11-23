export function environmentKeyEditable(
  name: string,
  declared: ReadonlySet<string>,
) {
  return (
    declared.has(name) ||
    (/^[A-Z][A-Z0-9_]{0,63}$/.test(name) &&
      !/^(?:LD_|DYLD_|DOCKER_|TYRAVEX_|NODE_OPTIONS$|BASH_ENV$|ENV$|PATH$|HOME$|SHELL$|USER$|LOGNAME$|PWD$|IFS$|PYTHONPATH$|PYTHONHOME$)/.test(
        name,
      ))
  );
}
