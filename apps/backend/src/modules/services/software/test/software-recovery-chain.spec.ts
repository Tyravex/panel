import { softwareRecoveryChain } from '../operations/software-recovery-chain';

const failed = (id: string, parent?: string) => ({
  id,
  action: parent ? 'RESTORE' : 'CHANGE',
  status: 'FAILED',
  phase: 'RECOVERY_REQUIRED',
  plan: parent ? { restoreOperationId: parent } : {},
});

describe('software recovery lineage', () => {
  it('includes failed restore descendants regardless of query ordering', () => {
    expect(
      softwareRecoveryChain(
        [
          failed('retry-2', 'retry-1'),
          failed('original'),
          failed('retry-1', 'original'),
        ],
        'original',
      ).sort(),
    ).toEqual(['original', 'retry-1', 'retry-2']);
  });
  it('keeps unrelated changes, restore targets and malformed plans blocked', () => {
    expect(
      softwareRecoveryChain(
        [
          failed('unrelated'),
          failed('other-restore', 'unrelated'),
          { ...failed('malformed'), action: 'RESTORE', plan: null },
        ],
        'original',
      ),
    ).toEqual(['original']);
  });
  it.each(['EXECUTING', 'UNKNOWN', 'PREPARED', 'COMPLETED'])(
    'does not accept a descendant with %s outcome',
    (status) => {
      expect(
        softwareRecoveryChain(
          [{ ...failed('retry', 'original'), status }],
          'original',
        ),
      ).toEqual(['original']);
    },
  );
  it('does not accept disconnected cycles or a failure without a recovery gate', () => {
    expect(
      softwareRecoveryChain(
        [
          failed('a', 'b'),
          failed('b', 'a'),
          { ...failed('retry', 'original'), phase: 'FAILED' },
        ],
        'original',
      ),
    ).toEqual(['original']);
  });
});
