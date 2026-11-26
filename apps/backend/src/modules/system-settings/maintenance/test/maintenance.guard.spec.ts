import { MaintenanceGuard } from '../maintenance.guard';
import type { ExecutionContext } from '@nestjs/common';

describe('Maintenance request policy', () => {
  const status = jest.fn(),
    authenticate = jest.fn();
  const guard = new MaintenanceGuard(
    { status } as never,
    { canActivate: authenticate } as never,
  );
  const context = (
    path: string,
    method = 'GET',
    user?: { roles: string[]; permissions: string[] },
  ) =>
    ({
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => ({ path, method, user }),
        getResponse: () => ({ setHeader: jest.fn() }),
      }),
    }) as unknown as ExecutionContext;
  beforeEach(() => {
    jest.resetAllMocks();
    status.mockResolvedValue({
      active: true,
      mode: 'restricted',
      endsAt: null,
    });
    authenticate.mockResolvedValue(true);
  });
  it.each([
    '/agent/nodes/node/environment',
    '/agent/nodes/node/workspace/request',
    '/nodes/node/heartbeat',
    '/auth/logout',
    '/maintenance',
    '/status/health',
  ])('keeps essential transport and recovery available: %s', async (path) => {
    expect(await guard.canActivate(context(path, 'POST'))).toBe(true);
    expect(status).not.toHaveBeenCalled();
  });
  it('blocks anonymous changes and permits the verified Owner or explicit bypass permission', async () => {
    await expect(
      guard.canActivate(context('/services', 'POST')),
    ).rejects.toThrow('PANEL_MAINTENANCE');
    expect(
      await guard.canActivate(
        context('/admin/configuration/maintenance', 'PATCH', {
          roles: ['Owner'],
          permissions: [],
        }),
      ),
    ).toBe(true);
    expect(
      await guard.canActivate(
        context('/services', 'POST', {
          roles: [],
          permissions: ['maintenance:bypass'],
        }),
      ),
    ).toBe(true);
  });
  it('allows read-only requests but protects mutations at the API boundary', async () => {
    status.mockResolvedValue({ active: true, mode: 'read-only', endsAt: null });
    expect(await guard.canActivate(context('/services'))).toBe(true);
    await expect(
      guard.canActivate(context('/services', 'PATCH')),
    ).rejects.toThrow();
  });
  it('never exempts an ordinary node edit or a path merely containing agent', async () => {
    await expect(
      guard.canActivate(context('/nodes/node', 'PATCH')),
    ).rejects.toThrow();
    await expect(
      guard.canActivate(context('/services/agent', 'POST')),
    ).rejects.toThrow();
  });
});
