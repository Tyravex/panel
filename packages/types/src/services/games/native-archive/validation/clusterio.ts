/** Native web access never delegates allocation, host or plugin administration. */
export function validateClusterioEnvironment(
  values: Record<string, string>,
): void {
  if (
    !/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(values.SERVER_NAME) ||
    (values.LAN_ONLY === "false" &&
      (!values.FACTORIO_USERNAME || !values.FACTORIO_TOKEN))
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
}
