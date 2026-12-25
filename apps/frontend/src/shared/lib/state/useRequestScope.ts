import { useLayoutEffect, useRef } from "react";

/** Async actions may finish after a dialog closes or switches to another resource. */
export function useRequestScope(scope: string) {
  const active = useRef<string | null>(null);
  useLayoutEffect(() => {
    active.current = scope;
    return () => {
      active.current = null;
    };
  }, [scope]);
  return active;
}
