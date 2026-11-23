import type { DomainRecord } from '@shared/types';

export function desiredRecords(
  hostname: string,
  endpoint: { ipv4: string | null; ipv6: string | null } | null,
  port: number | null,
  minecraft: boolean,
): DomainRecord[] {
  if (!endpoint || !port) return [];
  const records: DomainRecord[] = [];
  if (endpoint.ipv4)
    records.push({ type: 'A', name: hostname, content: endpoint.ipv4 });
  if (endpoint.ipv6)
    records.push({ type: 'AAAA', name: hostname, content: endpoint.ipv6 });
  if (minecraft && records.length)
    records.push({
      type: 'SRV',
      name: `_minecraft._tcp.${hostname}`,
      content: `0 0 ${port} ${hostname}`,
      port,
      target: hostname,
    });
  return records;
}
