/** Keep path/INI values data-only; address, ports and native plugin policy are administrator-owned. */
export function validateAssettoEnvironment(values: Record<string, string>) {
  if (
    !/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(values.SERVER_NAME) ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(values.TRACK_NAME) ||
    (values.TRACK_LAYOUT !== "" &&
      !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(values.TRACK_LAYOUT)) ||
    (values.JOIN_PASSWORD !== "" &&
      !/^[A-Za-z0-9._~+/-]{12,64}$/.test(values.JOIN_PASSWORD))
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
}
