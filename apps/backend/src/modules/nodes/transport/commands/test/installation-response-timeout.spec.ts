import { installationResponseTimeout } from '../installation-response-timeout';
import { AgentPendingCommands } from '../agent-pending-commands';

describe('Large reviewed installation budgets', () => {
  const command = {
    commandId: 'c',
    operation: 'service.install',
    serviceId: 's',
    parameters: {
      formatVersion: 2,
      egg: { key: 'tyravex.rust.vanilla' },
    },
  };
  it('lets Rust run to its compiled limit, but does not extend ordinary commands or accept remote timeout overrides', () => {
    expect(installationResponseTimeout(command)).toBe(66 * 60_000);
    expect(
      installationResponseTimeout({ ...command, operation: 'service.start' }),
    ).toBe(16 * 60_000);
    expect(
      installationResponseTimeout({
        ...command,
        parameters: {
          formatVersion: 2,
          egg: { key: 'unknown' },
          installTimeoutSeconds: 999999999,
        },
      }),
    ).toBe(16 * 60_000);
  });
  it('does not retire a still-running large installation at the legacy timeout, and expires precisely at its own boundary', () => {
    const registry = new AgentPendingCommands();
    const pending = {
      commandId: 'c',
      nodeId: 'n',
      serviceId: 's',
      operation: 'service.install',
      sessionId: 'session',
      createdAt: 1000,
      installationV2: true,
      responseTimeoutMs: 66 * 60_000,
    };
    expect(registry.register(pending)).toBe(true);
    expect(registry.expire(1000 + 16 * 60_000, 120_000, 16 * 60_000)).toEqual(
      [],
    );
    expect(
      registry.expire(1000 + 66 * 60_000 - 1, 120_000, 16 * 60_000),
    ).toEqual([]);
    expect(registry.expire(1000 + 66 * 60_000, 120_000, 16 * 60_000)).toEqual([
      pending,
    ]);
    for (const responseTimeoutMs of [NaN, Infinity, -1, 0, 126 * 60_000 + 1])
      expect(registry.register({ ...pending, responseTimeoutMs })).toBe(false);
  });
});
