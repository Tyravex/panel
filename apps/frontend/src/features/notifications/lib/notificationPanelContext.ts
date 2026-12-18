export function notificationPanelContext(pathname: string) {
  return pathname === "/admin" || pathname.startsWith("/admin/")
    ? ("ADMIN" as const)
    : ("PERSONAL" as const);
}
export const notificationHistoryPath = (audience: "PERSONAL" | "ADMIN") =>
  audience === "ADMIN" ? "/admin/notifications" : "/notifications";
export const notificationSettingsPath = (audience: "PERSONAL" | "ADMIN") =>
  audience === "ADMIN"
    ? "/admin/account/notifications"
    : "/settings/notifications";
