import {
  updateEvents,
  updatePresentation,
} from '../execution/update-presentation';
import { PANEL_UPDATE_STAGES } from '@shared/types';

describe('Public update progress', () => {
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
