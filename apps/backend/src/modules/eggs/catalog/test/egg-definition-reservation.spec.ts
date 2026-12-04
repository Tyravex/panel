import { eggDefinitionWorkspaceReservation } from '../egg-definition-reservation';
import { WORKSPACE_READS } from '@/modules/services/workspace/workspace-contract';

describe('Compatible Egg definition workspace reservation', () => {
  const now = new Date('2026-12-01T12:00:00Z');
  it('keeps every prepared, sent, executing or uncertain draft request reserved', () => {
    expect(eggDefinitionWorkspaceReservation('service', false, now)).toEqual({
      serviceId: 'service',
      status: { in: ['PREPARED', 'SENT', 'EXECUTING', 'UNKNOWN'] },
    });
  });
  it('ignores only classified reads and expired uncertain ordinary file requests for installed volumes', () => {
    expect(eggDefinitionWorkspaceReservation('service', true, now)).toEqual({
      serviceId: 'service',
      status: { in: ['PREPARED', 'SENT', 'EXECUTING', 'UNKNOWN'] },
      operation: { notIn: [...WORKSPACE_READS] },
      OR: [
        { status: { not: 'UNKNOWN' } },
        {
          operation: {
            notIn: [
              'files.write',
              'files.mkdir',
              'files.rename',
              'files.remove',
              'files.copy',
              'files.archive',
              'files.extract',
            ],
          },
        },
        { expiresAt: { gt: now } },
      ],
    });
    expect(WORKSPACE_READS).toEqual(
      expect.arrayContaining([
        'runtime.logs',
        'runtime.console',
        'software.detect',
        'minecraft.status.read',
      ]),
    );
  });
});
