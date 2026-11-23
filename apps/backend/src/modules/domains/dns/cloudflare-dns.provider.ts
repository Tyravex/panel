import { Injectable } from '@nestjs/common';
import type { DomainRecord } from '@shared/types';

interface CloudflareRecord {
  id: string;
  name: string;
  type: string;
  content: string;
  comment?: string;
  proxied?: boolean;
  data?: { port?: number; target?: string; priority?: number; weight?: number };
}
interface Zone {
  hostname: string;
  providerZoneId: string | null;
}

@Injectable()
export class CloudflareDnsProvider {
  configured() {
    return Boolean(process.env.DOMAIN_CLOUDFLARE_API_TOKEN);
  }
  private async api<T>(
    path: string,
    method = 'GET',
    body?: unknown,
  ): Promise<T> {
    if (!this.configured()) throw new Error('DOMAIN_PROVIDER_NOT_CONFIGURED');
    let response: Response;
    try {
      response = await fetch(`https://api.cloudflare.com/client/v4/${path}`, {
        method,
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: `Bearer ${process.env.DOMAIN_CLOUDFLARE_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new Error('DOMAIN_PROVIDER_UNAVAILABLE');
    }
    const result = (await response.json()) as { success?: boolean; result?: T };
    if (!response.ok || !result.success)
      throw new Error('DOMAIN_PROVIDER_FAILED');
    return result.result as T;
  }
  private async zone(zone: Zone) {
    if (!zone.providerZoneId || !/^[a-f0-9]{32}$/i.test(zone.providerZoneId))
      throw new Error('DOMAIN_PROVIDER_NOT_CONFIGURED');
    const remote = await this.api<{ name: string }>(
      `zones/${zone.providerZoneId}`,
    );
    if (
      remote.name !== zone.hostname &&
      !zone.hostname.endsWith(`.${remote.name}`)
    )
      throw new Error('DOMAIN_ZONE_MISMATCH');
    return `zones/${zone.providerZoneId}/dns_records`;
  }
  private async records(path: string, name: string) {
    const values = await this.api<CloudflareRecord[]>(
      `${path}?name=${encodeURIComponent(name)}&per_page=100`,
    );
    if (!Array.isArray(values) || values.length >= 100)
      throw new Error('DOMAIN_RECORD_CONFLICT');
    return values;
  }
  async apply(
    zone: Zone,
    domainId: string,
    records: DomainRecord[],
  ): Promise<string[]> {
    const path = await this.zone(zone);
    const marker = `tyravex-domain:${domainId}`;
    const ids: string[] = [];
    // Inspect all names before writing. Never adopt or overwrite foreign records.
    const existing = new Map<string, CloudflareRecord[]>();
    for (const name of new Set(records.map((record) => record.name))) {
      const values = await this.records(path, name);
      if (values.some((record) => record.comment !== marker))
        throw new Error('DOMAIN_RECORD_CONFLICT');
      existing.set(name, values);
    }
    for (const record of records) {
      const current = existing
        .get(record.name)!
        .find((value) => value.type === record.type);
      const data =
        record.type === 'SRV'
          ? { priority: 0, weight: 0, port: record.port, target: record.target }
          : undefined;
      const body = {
        type: record.type,
        name: record.name,
        ttl: 300,
        comment: marker,
        ...(data ? { data } : { content: record.content, proxied: false }),
      };
      if (current && current.content === record.content && !current.proxied) {
        ids.push(current.id);
        continue;
      }
      const saved = await this.api<CloudflareRecord>(
        `${path}${current ? `/${current.id}` : ''}`,
        current ? 'PUT' : 'POST',
        body,
      );
      ids.push(saved.id);
    }
    // Remove only this domain's obsolete address family records.
    for (const values of existing.values())
      for (const value of values)
        if (!ids.includes(value.id))
          await this.api(`${path}/${value.id}`, 'DELETE');
    return ids;
  }
  async remove(zone: Zone, domainId: string, hostname: string) {
    const path = await this.zone(zone);
    const marker = `tyravex-domain:${domainId}`;
    for (const name of [hostname, `_minecraft._tcp.${hostname}`])
      for (const record of await this.records(path, name)) {
        if (record.comment === marker)
          await this.api(`${path}/${record.id}`, 'DELETE');
      }
  }
}
