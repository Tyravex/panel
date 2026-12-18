import {
  deletionOrder,
  retainedTables,
  RESET_KNOWN_TABLES,
} from '../reset-catalog';
import { resetSelection } from '../reset-input';
import { signalPanelReset, waitForPanelReset } from '../reset-lifecycle';
import { removeResetDerivedPreferences } from '../reset-derived-preferences';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, basename, sep } from 'node:path';
import {
  prepareSetupToken,
  rotateSetupToken,
} from '@/modules/setup/setup-token-file';

describe('panel reset policies', () => {
  it('does not retain services or plugins through derived notification preferences', () => {
    const edges = [
      { child: 'NotificationPreference', parent: 'User', onDelete: 'c' },
      { child: 'NotificationPreference', parent: 'Service', onDelete: 'c' },
      { child: 'Service', parent: 'ArtworkChoice', onDelete: 'r' },
      { child: 'ArtworkChoice', parent: 'Plugin', onDelete: 'r' },
    ];
    for (const keep of [[], ['accounts']] as 'accounts'[][]) {
      const retained = retainedTables('selective', keep, edges);
      expect(retained.has('User')).toBe(true);
      expect(retained.has('NotificationPreference')).toBe(true);
      expect(retained.has('Service')).toBe(false);
      expect(retained.has('Plugin')).toBe(false);
    }
    expect(
      retainedTables('selective', ['services'], edges).has('Service'),
    ).toBe(true);
  });
  it('cleans only derived scopes whose service or account will be removed', async () => {
    const deleteMany = jest.fn();
    const db = { notificationPreference: { deleteMany } } as never;
    await removeResetDerivedPreferences(
      db,
      new Set(['NotificationPreference', 'User']),
      false,
      7,
    );
    expect(deleteMany).toHaveBeenLastCalledWith({
      where: { OR: [{ serviceId: { not: null } }, { userId: { not: 7 } }] },
    });
    await removeResetDerivedPreferences(
      db,
      new Set(['NotificationPreference', 'User']),
      true,
      7,
    );
    expect(deleteMany).toHaveBeenLastCalledWith({
      where: { OR: [{ serviceId: { not: null } }] },
    });
    deleteMany.mockClear();
    await removeResetDerivedPreferences(
      db,
      new Set(['NotificationPreference', 'User', 'Service']),
      true,
      7,
    );
    await removeResetDerivedPreferences(db, new Set(), false, 7);
    expect(deleteMany).not.toHaveBeenCalled();
  });
  it('clears alert incident state with system settings even when account/history groups are retained', () => {
    expect(RESET_KNOWN_TABLES.has('SystemAlertIncident')).toBe(true);
    expect(
      retainedTables('selective', ['accounts', 'history'], []).has(
        'SystemAlertIncident',
      ),
    ).toBe(false);
    expect(retainedTables('full', [], []).has('SystemAlertIncident')).toBe(
      false,
    );
  });
  it('keeps branding snapshots with appearance and clears them during a full reset', () => {
    expect(RESET_KNOWN_TABLES.has('PanelBrandingHistory')).toBe(true);
    expect(
      retainedTables('selective', ['appearance'], []).has(
        'PanelBrandingHistory',
      ),
    ).toBe(true);
    expect(retainedTables('full', [], []).has('PanelBrandingHistory')).toBe(
      false,
    );
  });
  it('rejects unknown categories, extra fields and retention in a full reset', () => {
    for (const body of [
      null,
      { mode: 'full', keep: ['accounts'] },
      { mode: 'selective', keep: ['worlds'] },
      { mode: 'full', keep: [], sql: 'DELETE' },
    ])
      expect(() => resetSelection(body)).toThrow('RESET_INVALID_SELECTION');
    expect(
      resetSelection({ mode: 'selective', keep: ['services', 'services'] }),
    ).toEqual({ mode: 'selective', keep: ['services'] });
  });
  it('retains the transitive dependencies of retained services', () => {
    const retained = retainedTables(
      'selective',
      ['services'],
      [
        { child: 'Service', parent: 'Egg' },
        { child: 'Egg', parent: 'EggRepository' },
        { child: 'Service', parent: 'Node' },
        { child: 'Node', parent: 'Location' },
      ],
    );
    expect([...retained]).toEqual(
      expect.arrayContaining([
        'Service',
        'Egg',
        'EggRepository',
        'Node',
        'Location',
        'User',
        'UserMfa',
      ]),
    );
    expect(retained.has('SystemConfiguration')).toBe(false);
    expect(retainedTables('full', [], []).size).toBe(0);
  });
  it('preserves logical plugin dependencies and never orders deletion across a cycle', () => {
    const retained = retainedTables('selective', ['plugins'], []);
    expect([...retained]).toEqual(
      expect.arrayContaining(['Service', 'User', 'Egg', 'Node']),
    );
    expect(
      deletionOrder(
        ['User', 'Job', 'AgentCommand'],
        [
          { child: 'AgentCommand', parent: 'Job' },
          { child: 'Job', parent: 'User' },
        ],
      ),
    ).toEqual(['AgentCommand', 'Job', 'User']);
    expect(() =>
      deletionOrder(
        ['A', 'B'],
        [
          { child: 'A', parent: 'B' },
          { child: 'B', parent: 'A' },
        ],
      ),
    ).toThrow('RESET_CYCLIC_SCHEMA');
    expect(RESET_KNOWN_TABLES.has('ExternalCustomerTable')).toBe(false);
  });
  it('preserves account keys selectively but always invalidates pending email confirmations', () => {
    const retained = retainedTables('selective', ['accounts'], []);
    expect(retained.has('AccountApiKey')).toBe(true);
    expect(retained.has('AccountSshKey')).toBe(true);
    expect(retained.has('AccountEmailChange')).toBe(false);
    expect(RESET_KNOWN_TABLES.has('AccountEmailChange')).toBe(true);
    expect(
      deletionOrder(
        ['User', 'AccountApiKey', 'AccountSshKey'],
        [
          { child: 'AccountApiKey', parent: 'User' },
          { child: 'AccountSshKey', parent: 'User' },
        ],
      ),
    ).toEqual(['AccountApiKey', 'AccountSshKey', 'User']);
  });
  it('retains plugin logical dependencies when appearance retains a plugin through a foreign key', () => {
    const retained = retainedTables(
      'selective',
      ['appearance'],
      [{ child: 'PanelTheme', parent: 'Plugin', onDelete: 'c' }],
    );
    for (const name of ['Plugin', 'Service', 'User', 'Node', 'Egg'])
      expect(retained.has(name)).toBe(true);
  });
  it('signals each accepted HTTP operation once even when both finish and close fire', async () => {
    const first = waitForPanelReset();
    signalPanelReset('first');
    signalPanelReset('first');
    await expect(first).resolves.toBe('first');
    const next = waitForPanelReset();
    signalPanelReset('second');
    await expect(next).resolves.toBe('second');
  });
  it('rotates a protected code without reinstating the initial deployment material', () => {
    const root = mkdtempSync(join(tmpdir(), 'tyravex-reset-token-'));
    if (
      !resolve(root).startsWith(resolve(tmpdir()) + sep) ||
      !basename(root).startsWith('tyravex-reset-token-')
    )
      throw new Error('Unsafe token fixture cleanup');
    try {
      const file = join(root, 'setup-token');
      const original = prepareSetupToken({ file });
      rotateSetupToken({ file });
      const current = readFileSync(file, 'utf8').trim();
      expect(current).toMatch(/^[a-f0-9]{64}$/);
      expect(current).not.toBe(original.token);
      expect(prepareSetupToken({ file }).token).toBe(current);
      expect(() =>
        prepareSetupToken({ file, material: original.token }),
      ).toThrow('SETUP_TOKEN_CONFLICT');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
