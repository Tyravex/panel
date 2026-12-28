import { useEffect, useRef } from "react";
import { PanelToaster, toast } from "@/shared/ui/toast";
import { useAuthStore } from "@/shared/session/model/auth.store";

export function ToastProvider() {
  const owner = useAuthStore(
    (state) => `${state.user?.id ?? "guest"}:${state.sessionVersion}`,
  );
  const previous = useRef(owner);
  useEffect(() => {
    // Service names and operation context from one session must not survive an account switch.
    if (previous.current !== owner) toast.dismiss();
    previous.current = owner;
  }, [owner]);
  return <PanelToaster />;
}
