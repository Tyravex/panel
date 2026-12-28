import { Navigate, useSearchParams } from "react-router-dom";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { networkDefaultPath } from "../config/networkNavigation";

export function NetworkLandingRedirect() {
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];
  const [params] = useSearchParams();
  const search = params.toString();
  return (
    <Navigate
      replace
      to={`${networkDefaultPath(permissions)}${search ? `?${search}` : ""}`}
    />
  );
}
