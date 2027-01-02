/** Map identifiers and console-script text are data, never catalog-selected executable arguments. */
export function validateNZPEnvironment(values: Record<string, string>) {
  if (
    !/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(values.SERVER_NAME) ||
    !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(values.MAP_NAME)
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
}
