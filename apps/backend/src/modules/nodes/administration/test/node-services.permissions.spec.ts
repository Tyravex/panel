import 'reflect-metadata';
/* eslint-disable @typescript-eslint/unbound-method -- Nest stores metadata on prototype handlers. */
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { PERMISSIONS_KEY } from '@/rbac/decorators/permissions.decorator';
import { NodeServicesController } from '../node-services.controller';
import { NodePortStateController } from '@/modules/node-network/ports/node-port-state.controller';

describe('node administration authorization', () => {
  it('requires both node and service read permissions to list assigned services', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, NodeServicesController),
    ).toEqual([JwtAuthGuard, PermissionsGuard]);
    expect(
      Reflect.getMetadata(
        PERMISSIONS_KEY,
        NodeServicesController.prototype.list,
      ),
    ).toEqual(['node:read', 'service:read:any']);
  });
  it('requires network and node management for individual port changes', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, NodePortStateController),
    ).toEqual([JwtAuthGuard, PermissionsGuard]);
    expect(
      Reflect.getMetadata(
        PERMISSIONS_KEY,
        NodePortStateController.prototype.change,
      ),
    ).toEqual(['node:read', 'node:manage', 'network:manage']);
  });
});
