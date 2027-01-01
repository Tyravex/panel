/** Native world selection is a safe directory component, never an arbitrary path or launch argument. */
export function validateRisingWorldEnvironment(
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
  if (
    values.WORLD_NAME &&
    (values.WORLD_NAME.trim() !== values.WORLD_NAME ||
      !/^[A-Za-z0-9][A-Za-z0-9 _-]{0,31}$/.test(values.WORLD_NAME))
  )
    throw invalid();
  const seed = values.WORLD_SEED;
  if (
    seed &&
    (!/^[0-9]+$/.test(seed) ||
      !Number.isInteger(Number(seed)) ||
      Number(seed) > 2147483647)
  )
    throw invalid();
}
