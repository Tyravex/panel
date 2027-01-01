/** Offline mode is an explicit owner choice, never an authentication fallback. */
export function validateEcoEnvironment(values: Record<string, string>): void {
  const invalid = () => new Error("STEAM_GAME_CONFIGURATION_INVALID");
  const name = values.SERVER_NAME;
  for (const key of ["SERVER_NAME", "JOIN_PASSWORD"]) {
    if (/[\p{Cc}\u2028\u2029]/u.test(values[key])) throw invalid();
  }
  if (
    !name ||
    name.trim() !== name ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(values.WORLD_NAME)
  )
    throw invalid();
  const token = values.SLG_TOKEN;
  if (/[^\x21-\x7e]/.test(token)) throw invalid();
  if (
    (values.LAN_ONLY === "false" && !token) ||
    (values.LAN_ONLY === "true" && values.ADVERTISE_ONLINE === "true")
  )
    throw invalid();
}
