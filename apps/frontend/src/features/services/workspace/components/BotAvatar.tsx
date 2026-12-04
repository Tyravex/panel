import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useBotAvatar } from "../../identity/hooks/useBotIdentity";

export function BotAvatar({
  serviceId,
  running,
}: {
  serviceId: string;
  running?: boolean;
}) {
  const identity = useBotAvatar(serviceId);
  const [failed, setFailed] = useState("");
  const previous = useRef({ serviceId, running });
  const refresh = useEffectEvent(() => {
    void identity.refresh().catch(() => {});
  });
  useEffect(() => {
    const stopped =
      previous.current.serviceId === serviceId &&
      previous.current.running === false;
    previous.current = { serviceId, running };
    if (stopped && running === true) refresh();
  }, [serviceId, running]);
  if (!identity.url || failed === identity.url) return null;
  return (
    <img
      src={identity.url}
      alt={identity.data?.name ?? ""}
      title={identity.data?.name}
      onError={() => setFailed(identity.url)}
      className="absolute inset-0 size-full object-cover"
    />
  );
}
