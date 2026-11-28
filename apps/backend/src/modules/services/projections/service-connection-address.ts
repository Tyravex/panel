import { connectionAddress } from '@/modules/node-network/network-validation';
import { serviceAddressHost } from '@/modules/node-network/addresses/service-address';

interface ConnectionService {
  nodeId: string | null;
  node?: {
    connectionHost: string | null;
    domainEndpoint: { hostname: string } | null;
  } | null;
  portAllocation?: {
    nodeId: string;
    hostPort: number;
    address?: {
      host: string;
      alias: string | null;
      ipv4: string | null;
      ipv6: string | null;
    } | null;
  } | null;
  minecraftConfiguration?: { serviceId: string } | null;
  domains?: { hostname: string }[];
}
export function serviceConnectionAddress(service: ConnectionService) {
  const primary = service.domains?.[0]?.hostname;
  const allocation =
    service.portAllocation?.nodeId === service.nodeId
      ? service.portAllocation
      : null;
  if (primary)
    return service.minecraftConfiguration || !allocation
      ? primary
      : connectionAddress(primary, allocation.hostPort);
  const host = serviceAddressHost(service);
  return host && allocation
    ? connectionAddress(host, allocation.hostPort)
    : null;
}
