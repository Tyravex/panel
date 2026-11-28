import 'reflect-metadata';
import { NetworkAdministrationController } from '../network-administration.controller';
import { DomainAdministrationController } from '@/modules/domains/domains.controller';
import { PERMISSIONS_KEY } from '@/rbac/decorators/permissions.decorator';
import { administrationQuery } from '@/infrastructure/http/administration-query';

describe('central network access and bounded queries', () => {
  it('requires both node and network read access for global addresses and pools', () => {
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, NetworkAdministrationController),
    ).toEqual(['node:read', 'network:read']);
  });
  it('requires service read access before listing service domain assignments', () => {
    const method = Object.getOwnPropertyDescriptor(
      DomainAdministrationController.prototype,
      'assignmentsList',
    )?.value as object;
    expect(Reflect.getMetadata(PERMISSIONS_KEY, method)).toEqual([
      'domain:read',
      'service:read:any',
    ]);
  });
  it.each([
    { page: '0' },
    { page: '-1' },
    { page: '1.5' },
    { page: ['1'] },
    { page: '100001' },
    { search: ['bad'] },
    { search: 'x'.repeat(101) },
    { pageSize: '100000' },
    { nodeId: {} },
  ])('rejects invalid and unbounded input %j', (input) => {
    expect(() => administrationQuery(input)).toThrow('NETWORK_INVALID_INPUT');
  });
  it('uses fixed page sizes and preserves supported filters', () => {
    expect(
      administrationQuery({ page: '2', search: '  Test  ', nodeId: 'node' }),
    ).toEqual({
      page: 2,
      pageSize: 20,
      skip: 20,
      search: 'Test',
      nodeId: 'node',
    });
  });
});
