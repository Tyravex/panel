import { describe, expect, it } from 'vitest';
import type { EggManifest } from '@shared/types';
import { profileProject, profileVariables } from '../profileSelection';

const manifest: EggManifest = { format: 'tyravex-egg', formatVersion: 1, id: 'bot', name: 'Bot', version: '1.0.0', category: 'discord_bot', runtime: { image: 'node:22', startup: 'npm start' }, resources: { memoryMb: 512, cpuPercent: 100, diskMb: 1024 },
  variables: [{ name: 'DISCORD_TOKEN', required: true, secret: true }], catalog: { contractVersion: 2, workingDirectory: '/app', install: { mode: 'nodejs', packageManager: 'npm' }, startup: { mode: 'npm-start' }, versions: [], defaultProfile: 'app', profiles: [{ id: 'app', name: 'App', startup: { mode: 'npm-start' }, application: { description: 'Application', author: 'Author', version: 'main', repositoryUrl: 'https://github.com/example/bot.git', reference: 'main', subdirectory: 'bot' }, variables: [{ name: 'TOKEN', required: true, secret: true }] }] } };

describe('Application selection', () => {
  it('fills project fields from the default application without supplying untrusted commands', () => {
    expect(profileProject(manifest.catalog!, '')).toEqual({ projectRepositoryUrl: 'https://github.com/example/bot.git', projectRef: 'main', projectSubdirectory: 'bot' });
  });
  it('uses application variables without retaining generic token requirements', () => {
    expect(profileVariables(manifest, '')).toEqual([{ name: 'TOKEN', required: true, secret: true }]);
  });
  it('preserves an intentionally empty application variable list', () => {
    expect(profileVariables({ ...manifest, catalog: { ...manifest.catalog!, profiles: [{ ...manifest.catalog!.profiles[0], variables: [] }] } }, '')).toEqual([]);
  });
});
