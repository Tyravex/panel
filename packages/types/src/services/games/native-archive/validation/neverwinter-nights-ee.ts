/** Native module stems cannot select a path or silently switch an existing saved campaign. */
export function validateNWNEnvironment(values: Record<string, string>) {
  if (
    !/^[A-Za-z0-9][A-Za-z0-9_-]{0,15}$/.test(values.MODULE_NAME) ||
    !/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(values.SERVER_NAME) ||
    [values.JOIN_PASSWORD, values.DM_PASSWORD].some(
      (value) => value !== "" && !/^[A-Za-z0-9._~+/-]{12,64}$/.test(value),
    )
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
}
