// Custom application variables cannot override the container's execution environment.
export function isApplicationEnvironmentKey(name: string): boolean {
  return /^[A-Z][A-Z0-9_]{0,63}$/.test(name) && !/^(?:LD_|DYLD_|DOCKER_|TYRAVEX_|NODE_OPTIONS$|BASH_ENV$|ENV$|PATH$|HOME$|SHELL$|USER$|LOGNAME$|PWD$|IFS$|PYTHONPATH$|PYTHONHOME$)/.test(name);
}
