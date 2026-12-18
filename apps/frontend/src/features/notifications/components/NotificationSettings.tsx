import { NotificationPreferenceEditor } from "./NotificationPreferenceEditor";
import { useLocation } from "react-router-dom";

export function NotificationSettings() {
  return (
    <NotificationPreferenceEditor
      administrative={useLocation().pathname.startsWith("/admin")}
    />
  );
}
