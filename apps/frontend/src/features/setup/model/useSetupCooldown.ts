import { useEffect, useRef, useState } from "react";

export function useSetupCooldown() {
  const deadline = useRef(0);
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!until) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= until) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [until]);

  return {
    retrySeconds: Math.max(0, Math.ceil((until - now) / 1000)),
    isBlocked: () => Date.now() < deadline.current,
    wait(seconds: number) {
      const current = Date.now();
      deadline.current = current + seconds * 1000;
      setNow(current);
      setUntil(deadline.current);
    },
  };
}
