/** These fields enter only local API payloads and private state, never shell commands. */
export function validateSatisfactoryEnvironment(
  values: Record<string, string>,
): void {
  const invalid = () => new Error("STEAM_GAME_CONFIGURATION_INVALID");
  const name = values.SERVER_NAME;
  if (
    name.trim() !== name ||
    !/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(name) ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(values.WORLD_NAME)
  )
    throw invalid();
  for (const key of ["JOIN_PASSWORD", "ADMIN_PASSWORD"]) {
    const value = values[key];
    if (key === "JOIN_PASSWORD" && !value) continue;
    if (!/^[A-Za-z0-9._~+/-]{12,64}$/.test(value)) throw invalid();
  }
  if (values.JOIN_PASSWORD === values.ADMIN_PASSWORD) throw invalid();
}
