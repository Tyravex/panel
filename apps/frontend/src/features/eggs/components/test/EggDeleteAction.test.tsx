// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { AdminEgg } from "@shared/types";
import { EggDeleteAction } from '../EggDeleteAction';
const mocks = vi.hoisted(() => ({ remove: vi.fn(), navigate: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('../../api/eggsApi', () => ({ eggsApi: { remove: mocks.remove } }));
const egg = { id: 'egg', name: 'Bot', version: '1.2.1', _count: { services: 0 } } as AdminEgg;
beforeEach(() => { vi.clearAllMocks(); mocks.remove.mockResolvedValue(undefined); });
afterEach(cleanup);
it('disables deletion for a version used by a service', () => {
  render(<EggDeleteAction egg={{ ...egg, _count: { services: 1 } }}/>);
  expect((screen.getByRole('button', { name: 'eggs.deleteVersion' }) as HTMLButtonElement).disabled).toBe(true);
  expect(mocks.remove).not.toHaveBeenCalled();
});
it('requires confirmation before deleting an unused version', async () => {
  render(<EggDeleteAction egg={egg}/>);
  fireEvent.click(screen.getByRole('button', { name: 'eggs.deleteVersion' }));
  expect(mocks.remove).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'common.confirm' }));
  await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/admin/eggs'));
  expect(mocks.remove).toHaveBeenCalledWith('egg');
});
