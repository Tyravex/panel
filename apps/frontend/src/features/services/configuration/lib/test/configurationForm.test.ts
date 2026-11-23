import { describe, expect, it } from 'vitest';
import { configurationInput, type ConfigurationFields } from '../configurationForm';
const baseline: ConfigurationFields = { sourceType: 'GIT', eggId: 'egg-1', projectRepositoryUrl: 'https://github.com/example/bot.git', projectRef: 'main', projectSubdirectory: '.', profileId: 'bot', runtimeVersion: '22' };
describe('Owner configuration payload', () => {
  it('switches to own files without submitting or requiring Git fields', () => {
    expect(configurationInput({ ...baseline, sourceType: 'FILES', projectRepositoryUrl: '' }, baseline, 'revision')).toEqual({ expectedUpdatedAt: 'revision', sourceType: 'FILES' });
  });
  it('chooses the application source without trusting a client-supplied repository URL', () => {
    expect(configurationInput({ ...baseline, sourceType: 'APPLICATION', profileId: 'app', projectRepositoryUrl: 'https://github.com/other/bot' }, baseline, 'revision')).toEqual({ expectedUpdatedAt: 'revision', sourceType: 'APPLICATION', profileId: 'app' });
  });
  it('allows replacing an Egg without carrying the previous project source', () => {
    expect(configurationInput({ ...baseline, eggId: 'new-egg', profileId: '', runtimeVersion: '', projectRepositoryUrl: '', projectRef: '', projectSubdirectory: '.' }, baseline, 'revision')).toEqual({ expectedUpdatedAt: 'revision', eggId: 'new-egg', profileId: '', runtimeVersion: '' });
  });
  it('does not re-resolve a pinned branch when only the runtime changes', () => {
    expect(configurationInput({ ...baseline, runtimeVersion: '24' }, baseline, 'revision')).toEqual({ expectedUpdatedAt: 'revision', runtimeVersion: '24' });
  });
  it('includes the complete project selection when the project directory changes', () => {
    expect(configurationInput({ ...baseline, projectSubdirectory: 'bot' }, baseline, 'revision')).toEqual({ expectedUpdatedAt: 'revision', projectRepositoryUrl: baseline.projectRepositoryUrl, projectRef: 'main', projectSubdirectory: 'bot' });
  });
  it('rejects clearing a configured repository instead of silently keeping an old commit', () => {
    expect(() => configurationInput({ ...baseline, projectRepositoryUrl: '' }, baseline, 'revision')).toThrow('PUBLIC_GIT_PROJECT_REQUIRED');
  });
});
