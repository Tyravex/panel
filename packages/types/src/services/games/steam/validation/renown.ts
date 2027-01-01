/** Keep private native configuration and world stems inside their compiled contracts. */
export function validateRenownEnvironment(
  values: Record<string, string>,
): void {
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(values.SERVER_NAME))
    throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
  for (const key of ["JOIN_PASSWORD", "ADMIN_PASSWORD"])
    if (values[key] !== "" && !/^[A-Za-z0-9._~+/-]{12,64}$/.test(values[key]))
      throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
  const save = values.SAVE_NAME;
  if (
    save &&
    (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(save) ||
      [
        "savegamemetadata",
        "playerfactionsaves",
        "adminwhitelist",
        "playertokens",
      ].includes(save.toLowerCase()))
  )
    throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
}
