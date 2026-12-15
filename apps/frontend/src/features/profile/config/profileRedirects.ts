/** Preserve saved links to the former profile tabs. */
export function profileSettingsRedirect(search: string, hash: string) {
  const tab = new URLSearchParams(search).get("tab");
  if (tab === "appearance" || (!tab && hash === "#service-appearance"))
    return "/settings/appearance";
  if (tab === "security") return "/profile#password";
  if (tab === "avatar") return "/profile#avatar";
  return null;
}
