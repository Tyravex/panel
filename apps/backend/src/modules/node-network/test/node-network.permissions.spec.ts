import 'reflect-metadata';
import { PERMISSIONS_KEY } from '@/rbac/decorators/permissions.decorator';
import {
  NodeNetworkController,
  ServiceNetworkController,
} from '../node-network.controller';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
describe('network permissions', () => {
  it('requires authentication for owner service addresses', () =>
    expect(
      Reflect.getMetadata(GUARDS_METADATA, ServiceNetworkController),
    ).toContain(JwtAuthGuard));
  it.each(['host', 'pool', 'toggle', 'removePool'] as const)(
    'requires node management for %s',
    (method) =>
      expect(
        Reflect.getMetadata(
          PERMISSIONS_KEY,
          NodeNetworkController.prototype[method],
        ),
      ).toEqual(['node:read', 'node:manage', 'network:manage']),
  );
  it.each(['reserve', 'release'] as const)(
    'requires both node and service management for %s',
    (method) =>
      expect(
        Reflect.getMetadata(
          PERMISSIONS_KEY,
          NodeNetworkController.prototype[method],
        ),
      ).toEqual([
        'node:read',
        'node:manage',
        'service:read:any',
        'service:manage:any',
        'network:manage',
      ]),
  );
});
