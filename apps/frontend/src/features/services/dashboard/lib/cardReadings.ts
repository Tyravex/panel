import type { ServiceCardMetrics } from "@shared/types";

export const CARD_READING_MAX_AGE = 30000;
export interface CardProcessReading {
  running: boolean;
  observedAt: string;
}
/** Client metadata never extends the agent observation's original lifetime. */
export interface ServiceCardReading extends ServiceCardMetrics {
  processReading?: CardProcessReading | null;
  receivedAt?: number;
}

function observation(
  running: unknown,
  timestamp: unknown,
): CardProcessReading | undefined {
  if (
    typeof running !== "boolean" ||
    typeof timestamp !== "string" ||
    !Number.isFinite(Date.parse(timestamp)) ||
    Date.parse(timestamp) <= 0
  )
    return;
  return { running, observedAt: timestamp };
}
function newest(...readings: (CardProcessReading | undefined)[]) {
  return readings.reduce<CardProcessReading | undefined>(
    (best, current) =>
      current &&
      (!best || Date.parse(current.observedAt) >= Date.parse(best.observedAt))
        ? current
        : best,
    undefined,
  );
}
function rawProcessReading(
  reading: ServiceCardMetrics,
): CardProcessReading | undefined {
  const runtime =
    reading.availability === "available"
      ? observation(
          reading.running,
          reading.observedAt === undefined
            ? reading.measuredAt
            : reading.observedAt,
        )
      : undefined;
  const players = reading.minecraft?.players;
  const minecraft =
    players?.state === "online" ||
    (players?.state === "stopped" && players.online === 0)
      ? observation(players.state === "online", players.measuredAt)
      : undefined;
  return newest(runtime, minecraft);
}
export function cardProcessReading(
  reading?: ServiceCardReading,
): CardProcessReading | undefined {
  if (
    !reading ||
    reading.availability === "agent-offline" ||
    reading.availability === "not-installed"
  )
    return;
  return reading.processReading !== undefined
    ? (reading.processReading ?? undefined)
    : rawProcessReading(reading);
}
export function mergeCardReadings(
  previous: readonly ServiceCardReading[],
  incoming: readonly ServiceCardMetrics[],
  now: number,
): ServiceCardReading[] {
  const byId = new Map(previous.map((reading) => [reading.serviceId, reading]));
  return incoming.map((reading) => {
    const disconnected =
      reading.availability === "agent-offline" ||
      reading.availability === "not-installed";
    const usable = (candidate: CardProcessReading | undefined) => {
      const timestamp = Date.parse(candidate?.observedAt ?? "");
      return (
        Number.isFinite(timestamp) &&
        timestamp <= now + 5000 &&
        now - timestamp < CARD_READING_MAX_AGE
      );
    };
    const latest = disconnected
      ? undefined
      : newest(
          ...[
            cardProcessReading(byId.get(reading.serviceId)),
            rawProcessReading(reading),
          ].filter(usable),
        );
    return { ...reading, processReading: latest ?? null, receivedAt: now };
  });
}
export function cardResourceTimestamp(reading?: ServiceCardReading): number {
  const timestamp =
    reading?.availability === "available"
      ? Date.parse(reading.measuredAt ?? "")
      : 0;
  return Number.isFinite(timestamp) && timestamp > 0
    ? Math.min(timestamp, reading?.receivedAt ?? timestamp)
    : 0;
}
