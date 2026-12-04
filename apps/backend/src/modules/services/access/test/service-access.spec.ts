import { resolveServiceAccess } from '../service-access.service';
import {
  workspacePermissions,
  isSensitiveServicePath,
  assertWorkspaceServicePermission,
} from '../workspace-access.policy';
import { assertDelegatable } from '../../members/delegation.policy';
import {
  SERVICE_PERMISSIONS,
  withServicePermissionDependencies,
  withoutServicePermission,
} from '@shared/types';

describe('Granular service access', () => {
  const database = () => ({
    service: { findUnique: jest.fn().mockResolvedValue({ userId: 1 }) },
    serviceMember: {
      findUnique: jest.fn().mockResolvedValue({
        permissions: ['service:view', 'service:console:view'],
        user: { isActive: true },
      }),
    },
  });
  it('gives the owner explicit service grants independent of global roles', async () => {
    const db = database();
    const access = await resolveServiceAccess(db as never, 1, 'service');
    expect(access.isOwner).toBe(true);
    expect(access.permissions).toEqual([...SERVICE_PERMISSIONS]);
    expect(db.serviceMember.findUnique).not.toHaveBeenCalled();
  });
  it('does not turn a viewer into a console operator', async () => {
    const db = database();
    await expect(
      resolveServiceAccess(db as never, 2, 'service', 'service:console:view'),
    ).resolves.toMatchObject({ isOwner: false });
    await expect(
      resolveServiceAccess(db as never, 2, 'service', 'service:console:send'),
    ).rejects.toThrow('SERVICE_PERMISSION_REQUIRED');
  });
  it('suspends non-administrative membership while the service has no owner', async () => {
    const db = database();
    db.service.findUnique.mockResolvedValue({ userId: null } as never);
    await expect(
      resolveServiceAccess(db as never, 2, 'service'),
    ).rejects.toThrow('not found');
    await expect(
      resolveServiceAccess(db as never, 99, 'service', [], true),
    ).resolves.toMatchObject({ ownerId: null });
  });
  it('reads current membership on every call and rejects deactivated accounts', async () => {
    const db = database();
    await resolveServiceAccess(db as never, 2, 'service');
    db.serviceMember.findUnique.mockResolvedValueOnce(null as never);
    await expect(
      resolveServiceAccess(db as never, 2, 'service'),
    ).rejects.toThrow('not found');
    db.serviceMember.findUnique.mockResolvedValueOnce({
      permissions: ['service:view'],
      user: { isActive: false },
    });
    await expect(
      resolveServiceAccess(db as never, 2, 'service'),
    ).rejects.toThrow('not found');
  });
  it('checks original owner identity for a queued workspace result', async () => {
    const db = database();
    await expect(
      assertWorkspaceServicePermission(
        db as never,
        2,
        'service',
        'runtime.status',
        {},
        false,
        99,
      ),
    ).rejects.toThrow('ownership changed');
  });
  it.each([
    '/project/.env',
    '/.env.local',
    '/.ssh/id_rsa',
    '/private.pem',
    '/credentials.json',
    '/secret/token.txt',
  ])('recognizes private paths: %s', (path) => {
    expect(isSensitiveServicePath(path)).toBe(true);
    expect(workspacePermissions('files.read', { path })).toContain(
      'service:files:secrets',
    );
  });
  it('requires explicit secrets access for indirect archives, copies and backup downloads', () => {
    for (const operation of [
      'files.archive',
      'files.extract',
      'files.copy',
      'backup.read',
      'backup.restore',
    ])
      expect(
        workspacePermissions(operation, { path: '/innocent.txt' }),
      ).toContain('service:files:secrets');
    expect(
      workspacePermissions('files.readChunk', { path: '/safe.zip' }),
    ).toContain('service:files:secrets');
    expect(
      workspacePermissions('files.read', { path: '/bot.js' }),
    ).not.toContain('service:files:secrets');
  });
  it('separates console input from viewing and file mutations from reads', () => {
    expect(workspacePermissions('runtime.input')).toContain(
      'service:console:send',
    );
    expect(workspacePermissions('runtime.console')).toContain(
      'service:console:view',
    );
    expect(workspacePermissions('files.write', { path: '/bot.js' })).toContain(
      'service:files:write',
    );
  });
  it('blocks delegation or editing of grants beyond the actor', async () => {
    const access = await resolveServiceAccess(
      database() as never,
      2,
      'service',
    );
    expect(() =>
      assertDelegatable(access, ['service:view', 'service:console:send']),
    ).toThrow('DELEGATION_DENIED');
    expect(() =>
      assertDelegatable(access, ['service:view'], ['service:files:secrets']),
    ).toThrow('DELEGATION_DENIED');
    expect(() => assertDelegatable(access, ['service:console:view'])).toThrow(
      'INVALID_PERMISSIONS',
    );
  });
  it('adds only non-secret prerequisites and rejects incomplete API grants', async () => {
    expect(withServicePermissionDependencies(['service:console:send'])).toEqual(
      expect.arrayContaining([
        'service:view',
        'service:console:view',
        'service:console:send',
      ]),
    );
    expect(
      withServicePermissionDependencies(['service:backups:download']),
    ).not.toContain('service:files:secrets');
    expect(
      withoutServicePermission(
        ['service:view', 'service:console:view', 'service:console:send'],
        'service:console:view',
      ),
    ).toEqual(['service:view']);
    const owner = await resolveServiceAccess(database() as never, 1, 'service');
    expect(() =>
      assertDelegatable(owner, ['service:view', 'service:software:manage']),
    ).toThrow('PREREQUISITE_REQUIRED');
  });
});
