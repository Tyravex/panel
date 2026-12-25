import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { PERMISSIONS_KEY } from '@/rbac/decorators/permissions.decorator';
import { AgentWebSocketLifecycle } from '../transport/websocket/agent-websocket.lifecycle';
import { NodesController } from '../nodes.controller';

describe('NodesController authorization', () => {
  it('requires JWT authentication before permission verification', () => {
    const guards: unknown = Reflect.getMetadata(
      GUARDS_METADATA,
      NodesController,
    );

    expect(guards).toEqual([JwtAuthGuard, PermissionsGuard]);
  });

  it('requires node:manage permission', () => {
    const permissions: unknown = Reflect.getMetadata(
      PERMISSIONS_KEY,
      NodesController,
    );

    expect(permissions).toEqual(['node:manage']);
  });

  it.each([
    ['findAll', 'node:read'],
    ['findOne', 'node:read'],
    ['capabilities', 'node:read'],
    ['remove', 'node:delete'],
  ])('requires %s permission %s', (method, permission) => {
    const permissions: unknown = Reflect.getMetadata(
      PERMISSIONS_KEY,

      Object.getOwnPropertyDescriptor(NodesController.prototype, method)
        ?.value as object,
    );

    expect(permissions).toEqual([permission]);
  });

  it.each(['create', 'update', 'rotateToken'])(
    'keeps node:manage as the class-level requirement for %s',
    (method) => {
      const permissions: unknown = Reflect.getMetadata(
        PERMISSIONS_KEY,

        Object.getOwnPropertyDescriptor(NodesController.prototype, method)
          ?.value as object,
      );

      expect(permissions).toBeUndefined();
    },
  );
  it('does not expose token hashes through the controller', async () => {
    const controller = new NodesController(
      {
        findById: jest.fn().mockResolvedValue({
          // Tutaj pozostaw dokładnie swoje dotychczasowe dane.
        }),
      } as unknown as ConstructorParameters<typeof NodesController>[0],
      {
        disconnectNode: jest.fn(),
      } as unknown as AgentWebSocketLifecycle,
    );

    await expect(controller.findOne('node-test')).resolves.not.toHaveProperty(
      'tokenHash',
    );
  });
});
