import { BadRequestException } from '@nestjs/common';
import { defaultRestartPolicy, restartPolicyInput } from '../restart-policy';
import { setServiceDesiredState } from '../restart-policy.store';
describe('controlled restart settings', () => {
  const valid = {
    enabled: true,
    maxAttempts: 3,
    initialDelaySeconds: 10,
    maxDelaySeconds: 300,
    resetAfterSeconds: 600,
    expectedVersion: 0,
  };
  it('starts disabled and stopped, with a bounded budget', () => {
    expect(defaultRestartPolicy('svc')).toMatchObject({
      enabled: false,
      desiredState: 'STOPPED',
      maxAttempts: 3,
      version: 0,
    });
  });
  it.each([
    { ...valid, maxAttempts: 0 },
    { ...valid, maxAttempts: 11 },
    { ...valid, initialDelaySeconds: 0 },
    { ...valid, maxDelaySeconds: 5 },
    { ...valid, resetAfterSeconds: 30 },
    { ...valid, desiredState: 'RUNNING' },
    { ...valid, expectedVersion: -1 },
  ])('rejects invalid limits and client supplied desired state', (input) => {
    expect(() => restartPolicyInput(input)).toThrow(BadRequestException);
  });
  it('preserves optimistic version on accepted policy', () => {
    expect(restartPolicyInput(valid)).toEqual(valid);
  });
  it('does not create policies or crash before migration', async () => {
    const tx = {
      $queryRaw: jest
        .fn<Promise<unknown>, [TemplateStringsArray, ...unknown[]]>()
        .mockResolvedValue([{ ready: false }]),
      $executeRaw: jest.fn<
        Promise<unknown>,
        [TemplateStringsArray, ...unknown[]]
      >(),
    };
    await setServiceDesiredState(tx as never, 'svc', 'STOPPED');
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });
  it('updates configured policies without enabling automatic restarts', async () => {
    const tx = {
      $queryRaw: jest
        .fn<Promise<unknown>, [TemplateStringsArray, ...unknown[]]>()
        .mockResolvedValue([{ ready: true }]),
      $executeRaw: jest
        .fn<Promise<unknown>, [TemplateStringsArray, ...unknown[]]>()
        .mockResolvedValue(0),
    };
    await setServiceDesiredState(tx as never, 'svc', 'STOPPED');
    const sql = tx.$executeRaw.mock.calls[0][0].join('?');
    expect(sql).toContain('UPDATE');
    expect(sql).not.toContain('INSERT');
    expect(sql).not.toContain('"enabled"');
  });
});
