/** Text becomes fixed argv values, never an owner-selected shell or network allocation. */
export function validateSRB2Environment(values: Record<string, string>) {
  if (
    !/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,63}$/.test(values.SERVER_NAME) ||
    !/^map[0-9a-z]{2}$/.test(values.MAP_NAME)
  )
    throw new Error("NATIVE_GAME_CONFIGURATION_INVALID");
}
