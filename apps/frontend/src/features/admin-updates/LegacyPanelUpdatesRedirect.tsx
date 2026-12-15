import { Navigate, useSearchParams } from "react-router-dom";
import { updateViewPath } from "./config/navigation";
export function LegacyPanelUpdatesRedirect() {
  const [query] = useSearchParams();
  const tab = query.get("tab");
  const view =
    tab === "history" || tab === "settings" || tab === "advanced"
      ? tab
      : "overview";
  const next = new URLSearchParams();
  const operation = query.get("operation");
  if (operation && /^[a-f0-9-]{36}$/.test(operation))
    next.set("operation", operation);
  return (
    <Navigate
      replace
      to={{ pathname: updateViewPath(view), search: next.toString() }}
    />
  );
}
