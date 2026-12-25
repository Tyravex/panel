import { testMatch } from '@/common/test/matchers';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  PanelUpdateHostChannel,
  hostProtocol,
} from '../execution/host-channel';

describe('Host executor dependency status', () => {
  const original = { ...process.env };
  let directory: string;
  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'tyravex-host-status-'));
    process.env.PANEL_UPDATER_DIRECTORY = directory;
    process.env.PANEL_UPDATER_KEY = 'a'.repeat(64);
    process.env.PANEL_UPDATER_DEPLOYMENT_ID = randomUUID();
  });
  afterEach(() => {
    for (const key of [
      'PANEL_UPDATER_DIRECTORY',
      'PANEL_UPDATER_KEY',
      'PANEL_UPDATER_DEPLOYMENT_ID',
    ]) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
    expect(directory.startsWith(join(tmpdir(), 'tyravex-host-status-'))).toBe(
      true,
    );
    rmSync(directory, { recursive: true, force: true });
  });
  function beat(reason: string | null, at = Date.now()) {
    writeFileSync(
      join(directory, 'heartbeat.json'),
      JSON.stringify(
        hostProtocol().seal(
          {
            deploymentId: process.env.PANEL_UPDATER_DEPLOYMENT_ID,
            updatedAt: at,
            ready: !reason,
            reason,
            managed: true,
            mode: 'docker',
            busy: false,
            retryAt: Date.now() + 5000,
          },
          process.env.PANEL_UPDATER_KEY!,
          'heartbeat',
        ),
      ),
    );
  }
  it('reports waiting instead of ready while preserving signed contact time', () => {
    beat('EXECUTOR_WAITING_DOCKER');
    expect(new PanelUpdateHostChannel().status()).toMatchObject({
      available: false,
      reason: 'EXECUTOR_WAITING_DOCKER',
      managed: true,
      lastContact: testMatch.any(String),
      retryAt: testMatch.any(String),
    });
  });
  it('never treats a stale successful heartbeat as online', () => {
    beat(null, Date.now() - 60000);
    expect(new PanelUpdateHostChannel().status()).toMatchObject({
      available: false,
      reason: 'EXECUTOR_OFFLINE',
      lastContact: testMatch.any(String),
    });
  });
  it('preserves recovery blocks and rejects unauthenticated status', () => {
    beat('UPDATE_RECOVERY_REQUIRED');
    expect(new PanelUpdateHostChannel().status().reason).toBe(
      'UPDATE_RECOVERY_REQUIRED',
    );
    process.env.PANEL_UPDATER_KEY = 'b'.repeat(64);
    expect(new PanelUpdateHostChannel().status().reason).toBe(
      'EXECUTOR_INVALID',
    );
  });
});
