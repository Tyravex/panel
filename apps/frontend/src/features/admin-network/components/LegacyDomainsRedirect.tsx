import { Navigate, useSearchParams } from "react-router-dom";

export function LegacyDomainsRedirect() {
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  if (next.has("tab")) {
    next.set("section", next.get("tab")!);
    next.delete("tab");
  }
  return (
    <Navigate
      replace
      to={{ pathname: "/admin/network/domains", search: next.toString() }}
    />
  );
}
