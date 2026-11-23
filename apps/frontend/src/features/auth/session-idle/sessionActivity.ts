export function isUserActivity(
  event: { isTrusted: boolean },
  visibility: string,
) {
  return event.isTrusted && visibility === "visible";
}
