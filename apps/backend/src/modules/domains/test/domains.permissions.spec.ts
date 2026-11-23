import 'reflect-metadata';
import {
  AdminServiceDomainsController,
  DomainAdministrationController,
  ServiceDomainsController,
} from '../domains.controller';
import { PERMISSIONS_KEY } from '@/rbac/decorators/permissions.decorator';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
describe('domain route guards', () => {
  it('authenticates owner routes and requires RBAC for administrative service access', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, ServiceDomainsController),
    ).toContain(JwtAuthGuard);
    expect(
      Reflect.getMetadata(GUARDS_METADATA, AdminServiceDomainsController),
    ).toEqual(expect.arrayContaining([JwtAuthGuard, PermissionsGuard]));
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, AdminServiceDomainsController),
    ).toEqual(['service:read:any', 'service:manage:any']);
  });
  it.each(['settings', 'createZone', 'updateZone'] as const)(
    'protects DNS configuration mutation %s',
    (method) => {
      expect(
        Reflect.getMetadata(
          PERMISSIONS_KEY,
          DomainAdministrationController.prototype[method],
        ),
      ).toEqual(['settings:manage']);
    },
  );
  it('requires node manage permission to change public endpoints', () => {
    expect(
      Reflect.getMetadata(
        PERMISSIONS_KEY,
        DomainAdministrationController.prototype.endpoint,
      ),
    ).toEqual(['node:read', 'node:manage']);
  });
});
