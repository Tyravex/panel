/** Native display text is data; private joining credentials never become command arguments. */
export function validateNuclearOptionEnvironment(
  values: Record<string, string>,
): void {
  if (
    !values.SERVER_NAME.trim() ||
    /[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(values.SERVER_NAME) ||
    (values.JOIN_PASSWORD !== "" &&
      !/^[A-Za-z0-9._~+/-]{12,64}$/.test(values.JOIN_PASSWORD))
  ) {
    throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
  }
}
