import type { ServiceCardMetrics } from '@shared/types';

/** Apply current grants after asynchronous reads, never the grants stored alongside cached telemetry. */
export function projectCardMetrics(
  value: ServiceCardMetrics,
  permissions: readonly string[],
): ServiceCardMetrics {
  const can = (key: string) => permissions.includes(key);
  const resources = can('service:resources:view');
  const players = can('service:minecraft:players:view');
  const appearance = can('service:appearance:view');
  return {
    ...value,
    ...(!resources
      ? {
          memoryBytes: null,
          cpuPercent: null,
          diskBytes: null,
          measuredAt: null,
          startedAt: null,
        }
      : {}),
    ...(!can('service:operations:view') ? { activeOperation: null } : {}),
    ...(value.minecraft
      ? {
          minecraft: {
            players: players ? value.minecraft.players : null,
            icon: appearance ? value.minecraft.icon : null,
            ...((players || appearance) && value.minecraft.refreshing
              ? { refreshing: true }
              : {}),
          },
        }
      : {}),
  };
}
