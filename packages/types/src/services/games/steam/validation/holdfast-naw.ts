/** Keep private text configuration values on one unambiguous native line. */
export function validateHoldfastEnvironment(
  values: Record<string, string>,
): void {
  const invalid = () => new Error("STEAM_GAME_CONFIGURATION_INVALID");
  const name = values.SERVER_NAME;
  if (
    name.trim() !== name ||
    !/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(name)
  )
    throw invalid();
  for (const key of ["JOIN_PASSWORD", "ADMIN_PASSWORD"]) {
    const value = values[key];
    if (value && !/^[A-Za-z0-9._~+/-]{12,64}$/.test(value)) throw invalid();
  }
}
