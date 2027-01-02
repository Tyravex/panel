/** Soldat INI values cannot introduce extra sections, commands or allocation overrides. */
export function validateSoldatEnvironment(values: Record<string, string>) {
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(values.SERVER_NAME))
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
  for (const key of ["ADMIN_PASSWORD", "JOIN_PASSWORD"])
    if (
      (key === "ADMIN_PASSWORD" || values[key] !== "") &&
      !/^[A-Za-z0-9._~+/-]{16,64}$/.test(values[key])
    )
      throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
}
