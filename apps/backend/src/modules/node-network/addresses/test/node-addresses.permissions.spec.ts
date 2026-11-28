import 'reflect-metadata';
import { PERMISSIONS_KEY } from '@/rbac/decorators/permissions.decorator';
import { NodeAddressesController } from '../node-addresses.controller';

describe('node address administration permissions', () => {
  it.each(['add', 'update', 'remove'])(
    'requires node and network management for %s',
    (method) => {
      const handler = Object.getOwnPropertyDescriptor(
        NodeAddressesController.prototype,
        method,
      )!.value as object;
      expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual([
        'node:read',
        'node:manage',
        'network:manage',
      ]);
    },
  );
  it('requires both node and network reads', () => {
    const handler = Object.getOwnPropertyDescriptor(
      NodeAddressesController.prototype,
      'list',
    )!.value as object;
    expect(Reflect.getMetadata(PERMISSIONS_KEY, handler)).toEqual([
      'node:read',
      'network:read',
    ]);
  });
});
