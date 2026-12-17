import { useCallback, useEffect, useRef } from "react";
import { toast as transport } from "sonner";

/** Sonner owns stacking/swipe dismissal; this timer also pauses for keyboard focus. */
export function useToastLifetime(
  id: string | number,
  duration: number,
  revision: string,
) {
  const remaining = useRef(duration);
  const started = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const paused = useRef(new Set<string>());
  const stop = useCallback(() => {
    if (timer.current !== undefined) {
      clearTimeout(timer.current);
      timer.current = undefined;
      remaining.current = Math.max(
        0,
        remaining.current - (Date.now() - started.current),
      );
    }
  }, []);
  const start = useCallback(() => {
    if (
      timer.current !== undefined ||
      paused.current.size ||
      !Number.isFinite(remaining.current)
    )
      return;
    started.current = Date.now();
    timer.current = setTimeout(() => {
      timer.current = undefined;
      transport.dismiss(id);
    }, remaining.current);
  }, [id]);
  const pause = useCallback(
    (reason: string) => {
      stop();
      paused.current.add(reason);
    },
    [stop],
  );
  const resume = useCallback(
    (reason: string) => {
      paused.current.delete(reason);
      start();
    },
    [start],
  );
  useEffect(() => {
    stop();
    remaining.current = duration;
    const visibility = () =>
      document.hidden ? pause("hidden") : resume("hidden");
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [duration, revision, pause, resume, stop]);
  return { pause, resume };
}
