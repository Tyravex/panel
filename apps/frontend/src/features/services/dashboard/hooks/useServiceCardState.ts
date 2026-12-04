import { servicePowerState } from "../../lifecycle/lib/servicePowerState";
import { useRuntimeFreshness } from "../../workspace/hooks/useRuntimeFreshness";
import {
  CARD_READING_MAX_AGE,
  cardProcessReading,
  cardResourceTimestamp,
  type ServiceCardReading,
} from "../lib/cardReadings";

export function useServiceCardState(
  metrics?: ServiceCardReading,
  stale = false,
) {
  const reading = cardProcessReading(metrics);
  const observed = Date.parse(reading?.observedAt ?? "");
  const statusFresh = useRuntimeFreshness(
    Number.isFinite(observed)
      ? Math.min(observed, metrics?.receivedAt ?? observed)
      : 0,
    CARD_READING_MAX_AGE,
  );
  const resourcesFresh = useRuntimeFreshness(
    cardResourceTimestamp(metrics),
    CARD_READING_MAX_AGE,
  );
  const received =
    metrics?.receivedAt ??
    Date.parse(metrics?.observedAt ?? metrics?.measuredAt ?? "");
  const operationFresh = useRuntimeFreshness(
    Number.isFinite(received) ? received : 0,
    CARD_READING_MAX_AGE,
  );
  const running = !stale && statusFresh ? reading?.running : undefined;
  const operation =
    !stale && operationFresh ? metrics?.activeOperation : undefined;
  return {
    running,
    resourcesFresh:
      !stale && resourcesFresh && metrics?.availability === "available",
    state: servicePowerState(running, operation),
    operation,
  };
}
