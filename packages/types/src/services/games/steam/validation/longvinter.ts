/** Keep private INI syntax unambiguous; identifiers are owner-selected EOS IDs. */
export function validateLongvinterEnvironment(
  values: Record<string, string>,
): void {
  if (
    !/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(values.SERVER_NAME) ||
    (values.JOIN_PASSWORD !== "" &&
      !/^[A-Za-z0-9]{12,64}$/.test(values.JOIN_PASSWORD)) ||
    (values.ADMIN_EOS_ID !== "" &&
      !/^[a-fA-F0-9]{32}$/.test(values.ADMIN_EOS_ID))
  ) {
    throw new Error("STEAM_GAME_CONFIGURATION_INVALID");
  }
}
