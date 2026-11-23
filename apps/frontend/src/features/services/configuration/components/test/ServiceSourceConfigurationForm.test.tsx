// @vitest-environment jsdom
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithUnsavedChanges } from '@/shared/lib/test/renderWithUnsavedChanges';
import { ServiceSourceConfigurationForm } from '../ServiceSourceConfigurationForm';
import type { OwnerServiceConfiguration } from '../../api/serviceConfigurationApi';
const mocks = vi.hoisted(() => ({ update: vi.fn(), eggs: vi.fn(), t: (key: string) => key }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: mocks.t }) }));
vi.mock('../../api/serviceConfigurationApi', () => ({ serviceConfigurationApi: { update: mocks.update, eggs: mocks.eggs } }));
const config = {
  id: 'service-1', editable: true, updatedAt: '2026-11-15T10:00:00.000Z', dockerImage: 'node:22', egg: null, category: { key: 'discord_bot', name: 'Discord' },
  eggConfiguration: { projectRepositoryUrl: 'https://github.com/example/bot.git', projectRef: 'main', projectSubdirectory: '.', projectCommit: 'a'.repeat(40), profileId: null, runtimeVersion: null },
} as OwnerServiceConfiguration;
afterEach(cleanup); beforeEach(() => { vi.clearAllMocks(); mocks.eggs.mockResolvedValue([]); });
const ChangingSnapshot = ({ incoming, onSaved }: { incoming: OwnerServiceConfiguration; onSaved: () => Promise<unknown> }) => {
  const [snapshot, setSnapshot] = useState(config);
  return <><button onClick={() => setSnapshot(incoming)}>server-update</button><ServiceSourceConfigurationForm configuration={snapshot} disabled={false} onSaved={onSaved} /></>;
};
it('preserves pending source edits when a secret-only save advances the revision', async () => {
  const onSaved = vi.fn(); const updated = { ...config, updatedAt: '2026-11-15T10:01:00.000Z' };
  renderWithUnsavedChanges(<ChangingSnapshot incoming={updated} onSaved={onSaved} />);
  fireEvent.change(screen.getByLabelText('adminServices.project.projectRef'), { target: { value: 'release' } });
  fireEvent.click(screen.getByRole('button', { name: 'server-update' }));
  expect((screen.getByLabelText('adminServices.project.projectRef') as HTMLInputElement).value).toBe('release');
  mocks.update.mockResolvedValue({ ...updated, eggConfiguration: { ...config.eggConfiguration, projectRef: 'release' } });
  fireEvent.click(screen.getByRole('button', { name: 'common.save' }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  expect(mocks.update).toHaveBeenCalledWith('service-1', { expectedUpdatedAt: updated.updatedAt, projectRepositoryUrl: config.eggConfiguration!.projectRepositoryUrl, projectRef: 'release', projectSubdirectory: '.' });
});
it('keeps the original revision when source changes elsewhere and retains edits on conflict', async () => {
  const onSaved = vi.fn(); const updated = { ...config, updatedAt: '2026-11-15T10:01:00.000Z', eggConfiguration: { ...config.eggConfiguration!, projectRef: 'other-source' } };
  renderWithUnsavedChanges(<ChangingSnapshot incoming={updated} onSaved={onSaved} />);
  fireEvent.change(screen.getByLabelText('adminServices.project.projectRef'), { target: { value: 'release' } });
  fireEvent.click(screen.getByRole('button', { name: 'server-update' }));
  mocks.update.mockRejectedValue(new Error('Service changed; reload before saving'));
  fireEvent.click(screen.getByRole('button', { name: 'common.save' }));
  await screen.findByRole('alert');
  expect(mocks.update.mock.calls[0][1].expectedUpdatedAt).toBe(config.updatedAt);
  expect((screen.getByLabelText('adminServices.project.projectRef') as HTMLInputElement).value).toBe('release');
  expect(onSaved).not.toHaveBeenCalled();
});
it('keeps source fields read-only after installation preparation becomes locked', () => {
  renderWithUnsavedChanges(<ServiceSourceConfigurationForm configuration={{ ...config, editable: false }} disabled={false} onSaved={vi.fn()} />);
  expect(screen.getByLabelText('adminServices.project.projectRepositoryUrl').closest('fieldset')?.disabled).toBe(true);
  expect(mocks.update).not.toHaveBeenCalled();
});
it('selects an application and applies its source before saving a single configuration request', async () => {
  const catalog = { contractVersion: 2, workingDirectory: '/app', install: { mode: 'nodejs', packageManager: 'npm' }, startup: { mode: 'npm-start' }, versions: [{ version: '22', image: 'node:22' }], defaultVersion: '22', defaultProfile: 'generic', profiles: [
    { id: 'generic', name: 'Own bot', startup: { mode: 'npm-start' } },
    { id: 'example-bot', name: 'ExampleBot', startup: { mode: 'node-file', entrypoint: 'src/index.js' }, application: { description: 'Discord bot', author: 'ExampleAuthor', version: 'Master', repositoryUrl: 'https://github.com/example/discord-bot.git', reference: 'Master', subdirectory: 'bot' }, variables: [{ name: 'TOKEN', required: true, secret: true }] },
  ] };
  mocks.eggs.mockResolvedValue([{ id: 'node-egg', name: 'Node.js', version: '1.2.0', manifest: { category: 'discord_bot', catalog, runtime: { image: 'node:22' } } }]);
  const onSaved = vi.fn();
  mocks.update.mockResolvedValue(config);
  renderWithUnsavedChanges(<ServiceSourceConfigurationForm configuration={config} disabled={false} onSaved={onSaved} />);
  await screen.findByRole('option', { name: /Node.js/ });
  fireEvent.change(screen.getByLabelText('services.profiles.eggSelect'), { target: { value: 'node-egg' } });
  fireEvent.change(screen.getByLabelText('services.profiles.select'), { target: { value: 'example-bot' } });
  expect(mocks.update).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'services.profiles.applySource' }));
  expect((screen.getByLabelText('services.sources.title') as HTMLSelectElement).value).toBe('APPLICATION');
  expect(screen.queryByLabelText('adminServices.project.projectRepositoryUrl')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'common.save' }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  expect(mocks.update).toHaveBeenCalledWith('service-1', { expectedUpdatedAt: config.updatedAt, sourceType: 'APPLICATION', eggId: 'node-egg', profileId: 'example-bot' });
});
