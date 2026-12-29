import { Injectable } from '@nestjs/common';
import { Resolver } from 'node:dns/promises';
import type { DomainRecord } from '@shared/types';
import { publicIp } from '../policy/domain-validation';

@Injectable()
export class DomainResolver {
  private resolver() {
    return new Resolver({ timeout: 2500, tries: 2 });
  }
  async owns(hostname: string, challenge: string): Promise<boolean> {
    try {
      return (await this.resolver().resolveTxt(`_tyravex.${hostname}`)).some(
        (parts) => parts.join('') === `tyravex-verification=${challenge}`,
      );
    } catch {
      return false;
    }
  }
  async absent(hostname: string): Promise<boolean> {
    const resolver = this.resolver();
    const queries = [
      () => resolver.resolve4(hostname),
      () => resolver.resolve6(hostname),
      () => resolver.resolveCname(hostname),
      () => resolver.resolveSrv(`_minecraft._tcp.${hostname}`),
      () => resolver.resolveSrv(`_hytale._udp.${hostname}`),
    ];
    return (
      await Promise.all(
        queries.map(async (query) => {
          try {
            return !(await query()).length;
          } catch (error) {
            return ['ENODATA', 'ENOTFOUND'].includes(
              (error as NodeJS.ErrnoException).code ?? '',
            );
          }
        }),
      )
    ).every(Boolean);
  }
  async matches(records: DomainRecord[]): Promise<boolean> {
    if (!records.length) return false;
    const resolver = this.resolver();
    try {
      const expectedFamilies = new Set(records.map((record) => record.type));
      // Unexpected address families can route part of the traffic to a different host.
      for (const type of ['A', 'AAAA'] as const)
        if (!expectedFamilies.has(type)) {
          try {
            if (
              (
                await (type === 'A'
                  ? resolver.resolve4(records[0].name)
                  : resolver.resolve6(records[0].name))
              ).length
            )
              return false;
          } catch (error) {
            if (
              !['ENODATA', 'ENOTFOUND'].includes(
                (error as NodeJS.ErrnoException).code ?? '',
              )
            )
              return false;
          }
        }
      return (
        await Promise.all(
          records.map(async (record) => {
            if (record.type === 'SRV') {
              const values = await resolver.resolveSrv(record.name);
              return (
                values.length > 0 &&
                values.every(
                  (value) =>
                    value.port === record.port &&
                    value.name.toLowerCase().replace(/\.$/, '') ===
                      record.target,
                )
              );
            }
            if (record.type === 'A') {
              const values = await resolver.resolve4(record.name);
              return (
                values.length > 0 &&
                values.every((value) => value === record.content)
              );
            }
            if (record.type === 'AAAA') {
              const values = await resolver.resolve6(record.name);
              return (
                values.length > 0 &&
                values.every((value) => publicIp(value, 6) === record.content)
              );
            }
            return false;
          }),
        )
      ).every(Boolean);
    } catch {
      return false;
    }
  }
}
