import { isIP } from 'node:net';
import { publicIp } from '@/modules/domains/policy/domain-validation';

interface AddressedService {
  nodeId: string | null;
  node?: {
    connectionHost?: string | null;
    domainEndpoint?: {
      hostname?: string;
      ipv4?: string | null;
      ipv6?: string | null;
    } | null;
  } | null;
  portAllocation?: {
    nodeId: string;
    addressId?: string | null;
    address?: {
      host: string;
      alias: string | null;
      ipv4: string | null;
      ipv6: string | null;
    } | null;
  } | null;
}

export function serviceAddressHost(service: AddressedService) {
  const address =
    service.portAllocation && service.portAllocation.nodeId === service.nodeId
      ? service.portAllocation.address
      : null;
  return (
    address?.alias ??
    address?.host ??
    service.node?.connectionHost ??
    service.node?.domainEndpoint?.hostname ??
    null
  );
}

/** Never publish a node's unrelated default IP for a specifically selected address. */
export function serviceDnsEndpoint(
  service: AddressedService,
): { ipv4: string | null; ipv6: string | null } | null {
  const allocation = service.portAllocation;
  if (allocation?.addressId && allocation.nodeId === service.nodeId) {
    const address = allocation.address;
    if (!address) return null;
    const family = isIP(address.host);
    let inferred: string | null = null;
    if (family === 4 || family === 6) {
      try {
        inferred = publicIp(address.host, family);
      } catch {
        /* Private or special-purpose addresses must not enter public DNS. */
      }
    }
    const endpoint = {
      ipv4: address.ipv4 ?? (family === 4 ? inferred : null),
      ipv6: address.ipv6 ?? (family === 6 ? inferred : null),
    };
    return endpoint.ipv4 || endpoint.ipv6 ? endpoint : null;
  }
  const endpoint = service.node?.domainEndpoint;
  return endpoint
    ? { ipv4: endpoint.ipv4 ?? null, ipv6: endpoint.ipv6 ?? null }
    : null;
}
