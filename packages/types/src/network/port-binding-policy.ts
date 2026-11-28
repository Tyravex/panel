/** Wildcard listeners conflict with every interface; aliases never create a new bind scope. */
export function networkBindingsConflict(
  left?: string,
  right?: string,
): boolean {
  return (
    !left ||
    !right ||
    left === "0.0.0.0" ||
    right === "0.0.0.0" ||
    left === "::" ||
    right === "::" ||
    left === right
  );
}
