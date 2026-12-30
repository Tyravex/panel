import type { EggNetwork, ServicePortBinding } from '@shared/types';

export interface StoredNetworkPort {
  addressId?: string | null;
  bindIp?: string;
  nodeId: string;
  hostPort: number;
  protocol: string;
}
export interface StoredNetworkReservation extends StoredNetworkPort {
  label: string;
}

export function networkBindings(
  requirements: EggNetwork,
  primary: StoredNetworkPort | null,
  reservations: StoredNetworkReservation[],
  nodeId: string | null,
): ServicePortBinding[] {
  if (
    !primary ||
    primary.nodeId !== nodeId ||
    primary.protocol !== requirements.ports[0]?.protocol ||
    (requirements.primaryPortRange !== undefined &&
      (primary.hostPort < requirements.primaryPortRange.minimum ||
        primary.hostPort > requirements.primaryPortRange.maximum))
  )
    return [];
  return requirements.ports.flatMap((slot, index) =>
    index === 0 ||
    reservations.some(
      (row) =>
        row.nodeId === nodeId &&
        (row.addressId ?? null) === (primary.addressId ?? null) &&
        (row.bindIp ?? '0.0.0.0') === (primary.bindIp ?? '0.0.0.0') &&
        row.protocol === slot.protocol &&
        row.hostPort === primary.hostPort + slot.hostOffset &&
        row.label === slot.name,
    )
      ? [
          {
            name: slot.name,
            protocol: slot.protocol,
            containerPort:
              requirements.portMapping === 'identity'
                ? primary.hostPort + slot.hostOffset
                : slot.containerPort,
            hostPort: primary.hostPort + slot.hostOffset,
            ...(primary.bindIp && primary.bindIp !== '0.0.0.0'
              ? { hostIp: primary.bindIp }
              : {}),
          },
        ]
      : [],
  );
}

export function networkBlockers(
  requirements: EggNetwork,
  host: string | null | undefined,
  primary: StoredNetworkPort | null,
  reservations: StoredNetworkReservation[],
  nodeId: string | null,
): string[] {
  if (
    requirements.mode === 'none' ||
    (requirements.mode === 'optional' && !primary)
  )
    return [];
  if (!requirements.ports.length) return ['NETWORK_REQUIREMENTS_MISSING'];
  const blockers: string[] = [];
  if (!host) blockers.push('NETWORK_ADDRESS_REQUIRED');
  if (
    networkBindings(requirements, primary, reservations, nodeId).length !==
    requirements.ports.length
  )
    blockers.push('NETWORK_PORT_GROUP_REQUIRED');
  return blockers;
}
