import type { DomainRecord, EggNetwork } from '@shared/types';

export function desiredRecords(
  hostname: string,
  endpoint: { ipv4: string | null; ipv6: string | null } | null,
  port: number | null,
  network: EggNetwork | boolean,
): DomainRecord[] {
  if (!endpoint || !port) return [];
  const records: DomainRecord[] = [];
  if (endpoint.ipv4)
    records.push({ type: 'A', name: hostname, content: endpoint.ipv4 });
  if (endpoint.ipv6)
    records.push({ type: 'AAAA', name: hostname, content: endpoint.ipv6 });
  const service =
    typeof network === 'boolean'
      ? network
        ? 'minecraft'
        : undefined
      : network.dns.mode === 'srv'
        ? network.dns.service
        : undefined;
  const protocol =
    typeof network === 'boolean'
      ? 'tcp'
      : (network.ports[0]?.protocol ?? 'tcp');
  if (service && records.length)
    records.push({
      type: 'SRV',
      name: `_${service}._${protocol}.${hostname}`,
      content: `0 0 ${port} ${hostname}`,
      port,
      target: hostname,
    });
  return records;
}
