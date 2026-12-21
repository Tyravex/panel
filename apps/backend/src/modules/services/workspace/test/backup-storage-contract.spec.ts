import { BadRequestException } from '@nestjs/common';
import {
  validateWorkspaceRequest,
  isWorkspaceRead,
} from '../workspace-contract';
import { workspacePermissions } from '../../access/workspace-access.policy';

describe('Backup storage boundary', () => {
  it.each([undefined, 'archive', 'restic'])(
    'accepts a known storage choice (%s)',
    (provider) => {
      expect(() =>
        validateWorkspaceRequest(
          'backup.create',
          provider ? { backupProvider: provider } : {},
        ),
      ).not.toThrow();
    },
  );
  it.each([
    { backupProvider: 's3:https://example.test' },
    { backupProvider: 'restic', repository: '/another-service' },
    { backupProvider: 'restic', resticBinary: '/custom-program' },
    { backupProvider: 'restic', password: 'not-accepted' },
  ])('rejects client-controlled engine settings', (args) => {
    expect(() => validateWorkspaceRequest('backup.create', args)).toThrow(
      BadRequestException,
    );
  });
  it('reserves maintenance as an operation with explicit permissions', () => {
    expect(workspacePermissions('backup.check')).toEqual([
      'service:view',
      'service:backups:view',
    ]);
    expect(workspacePermissions('backup.prune')).toEqual([
      'service:view',
      'service:backups:delete',
    ]);
    expect(isWorkspaceRead('backup.check')).toBe(false);
    expect(isWorkspaceRead('backup.prune')).toBe(false);
    expect(() =>
      validateWorkspaceRequest('backup.prune', { backupId: 'irrelevant' }),
    ).toThrow();
  });
});
