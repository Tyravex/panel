import {
  updateEvents,
  updatePresentation,
} from '../execution/update-presentation';
import { PANEL_UPDATE_STAGES } from '@shared/types';

describe('Public update progress', () => {
  it('publishes bounded plugin conflicts without private exception fields', () => {
    const conflict = {
      id: 'tyravex.support-center',
      name: 'Support Center',
      installedVersion: '0.4.0',
      targetVersion: '0.4.1',
      reason: 'VERSION_UNSUPPORTED',
      path: 'private/path',
      password: 'secret',
    };
    const result = updatePresentation(
      { phase: 'FAILED', outcome: { pluginConflicts: [conflict] } },
      '1.0.0-rc.10',
    );
    expect(result.pluginConflicts).toEqual([
      {
        id: conflict.id,
        name: conflict.name,
        installedVersion: conflict.installedVersion,
        targetVersion: conflict.targetVersion,
        reason: conflict.reason,
      },
    ]);
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(
      updatePresentation(
        { pluginConflicts: result.pluginConflicts },
        '1.0.0-rc.10',
      ).pluginConflicts,
    ).toEqual(result.pluginConflicts);
    for (const invalid of [
      { ...conflict, targetVersion: [] },
      { ...conflict, name: 'x'.repeat(121) },
      { ...conflict, reason: {} },
      { ...conflict, id: '../private' },
    ])
      expect(
        updatePresentation(
          { outcome: { pluginConflicts: [invalid] } },
          '1.0.0-rc.10',
        ).pluginConflicts,
      ).toEqual([]);
    expect(
      updatePresentation(
        { pluginConflicts: Array.from({ length: 110 }, () => conflict) },
        '1.0.0-rc.10',
      ).pluginConflicts,
    ).toHaveLength(100);
  });
  it.each([undefined, null, false, 0, 1, 'true', [], {}])(
    'does not infer a passed health probe from %p',
    (healthVerified) => {
      const progress = updatePresentation(
        {
          phase: 'SUCCEEDED',
          outcome: { version: '1.0.1', commit: 'a'.repeat(40), healthVerified },
        },
        '1.0.1',
      );
      expect(progress.healthVerified).toBe(false);
      expect(progress.verifiedCommit).toBeUndefined();
    },
  );
  it('rejects a commit coerced from an array despite a positive health flag', () => {
    expect(
      updatePresentation(
        {
          phase: 'SUCCEEDED',
          outcome: {
            version: '1.0.1',
            commit: ['a'.repeat(40)],
            healthVerified: true,
          },
        },
        '1.0.1',
      ).healthVerified,
    ).toBe(false);
  });
  it('requires a receipt for the exact target version and commit before success', () => {
    const receipt = {
      phase: 'SUCCEEDED',
      outcome: {
        version: '1.0.1',
        commit: 'a'.repeat(40),
        healthVerified: true,
      },
    };
    expect(updatePresentation(receipt, '1.0.1')).toMatchObject({
      healthVerified: true,
      completedStages: [...PANEL_UPDATE_STAGES],
    });
    expect(updatePresentation(receipt, '1.0.2').healthVerified).toBe(false);
    expect(
      updatePresentation(
        { ...receipt, outcome: { ...receipt.outcome, healthVerified: false } },
        '1.0.1',
      ).healthVerified,
    ).toBe(false);
    expect(
      updatePresentation({ ...receipt, outcome: { version: '1.0.1' } }, '1.0.1')
        .healthVerified,
    ).toBe(false);
  });
  it('publishes bounded structured events and drops raw output and unknown phases', () => {
    const event = {
      phase: 'HEALTHCHECK',
      at: Date.now(),
      level: 'info',
      output: 'password=secret',
    };
    expect(
      updateEvents([event, { ...event, phase: 'arbitrary output' }]),
    ).toEqual([{ phase: 'HEALTHCHECK', at: event.at, level: 'info' }]);
    expect(updateEvents(Array.from({ length: 100 }, () => event))).toHaveLength(
      80,
    );
    expect(
      JSON.stringify(
        updatePresentation(
          { events: [event], bytesTotal: Infinity, bytesReceived: 10 },
          '1.0.1',
        ),
      ),
    ).not.toContain('secret');
  });
});
