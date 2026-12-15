/** Old settings bookmarks retain their meaning after removing horizontal tabs. */
export function getSettingsRedirect(search: string) {
  const tab = new URLSearchParams(search).get("tab");
  if (tab === "session") return "/settings/preferences";
  if (tab === "appearance") return "/settings/appearance";
  if (tab === "egg-tags") return "/settings/preferences";
  return "/settings/notifications";
}
