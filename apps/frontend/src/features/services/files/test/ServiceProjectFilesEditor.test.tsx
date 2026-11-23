// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithUnsavedChanges } from '@/shared/lib/test/renderWithUnsavedChanges';
import { ServiceProjectFilesEditor } from '../ServiceProjectFilesEditor';
const mocks = vi.hoisted(() => ({ get: vi.fn(), upload: vi.fn(), remove: vi.fn(), t: (key: string) => key }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: mocks.t }) }));
vi.mock('../projectFilesApi', () => ({ projectFilesApi: () => ({ get: mocks.get, upload: mocks.upload, remove: mocks.remove }) }));
const state = { updatedAt: '2026-11-16T10:00:00.000Z', sourceType: 'FILES', editable: true, files: [], blockers: ['PROJECT_FILES_REQUIRED'] };
beforeEach(() => { vi.clearAllMocks(); mocks.get.mockResolvedValue(state); }); afterEach(cleanup);
it('uploads selected files with the server revision without a Git repository', async () => {
  const saved = vi.fn(); const next = { ...state, updatedAt: '2026-11-16T10:01:00.000Z', files: [{ path: 'index.js', size: 1, sha256: 'a'.repeat(64) }], blockers: [] };
  mocks.upload.mockResolvedValue(next);
  renderWithUnsavedChanges(<ServiceProjectFilesEditor serviceId="service-1" onSaved={saved} />);
  await screen.findByText('services.sources.empty');
  const file = new File(['x'], 'index.js');
  fireEvent.change(screen.getByLabelText('services.sources.chooseFiles'), { target: { files: [file] } });
  fireEvent.click(screen.getByRole('button', { name: 'services.sources.upload' }));
  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(mocks.upload).toHaveBeenCalledWith('service-1', 'index.js', file, state.updatedAt, expect.any(AbortSignal));
  expect(screen.getByText(/index.js/)).toBeTruthy();
});
it('keeps upload controls locked when a service operation locks the files', async () => {
  mocks.get.mockResolvedValue({ ...state, editable: false });
  renderWithUnsavedChanges(<ServiceProjectFilesEditor serviceId="service-1" />);
  await screen.findByText('services.sources.filesLocked');
  expect(screen.getByLabelText('services.sources.chooseFiles').closest('fieldset')?.disabled).toBe(true);
  expect(mocks.upload).not.toHaveBeenCalled();
});
