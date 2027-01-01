/** Optional credentials remain private launcher data; reject separators before transport. */
export function validateLACOnlineEnvironment(
  values: Record<string, string>,
): void {
  if (
    (values.ADMIN_CODE && !/^[0-9]{12,16}$/.test(values.ADMIN_CODE)) ||
    (values.JOIN_PASSWORD &&
      !/^[A-Za-z0-9._~+/-]{12,64}$/.test(values.JOIN_PASSWORD)) ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(values.RP_USERNAME) ||
    (values.RP_PASSWORD &&
      !/^[A-Za-z0-9._~+/-]{16,64}$/.test(values.RP_PASSWORD))
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
}
