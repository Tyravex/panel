/** Keep private native configuration numeric and independent of executable arguments. */
export function validatePlainsOfPainEnvironment(
  values: Record<string, string>,
): void {
  const invalid = () => new Error("STEAM_GAME_CONFIGURATION_INVALID");
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(values.SERVER_NAME))
    throw invalid();
  if (
    values.JOIN_PASSWORD &&
    !/^[A-Za-z0-9._~+/-]{12,64}$/.test(values.JOIN_PASSWORD)
  )
    throw invalid();
  for (const key of ["WORLD_ID", "WORLD_SEED"]) {
    const value = values[key];
    if (!value) continue;
    const n = Number(value);
    if (
      !/^[0-9]+$/.test(value) ||
      !Number.isInteger(n) ||
      n > 2147483647 ||
      (key === "WORLD_ID" && n === 0)
    )
      throw invalid();
  }
}
