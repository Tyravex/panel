// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ServiceEggOption } from '../../api/adminServicesApi';
import { ServiceApplicationCatalog } from '../ServiceApplicationCatalog';
const mocks = vi.hoisted(() => ({ get: vi.fn(), t: (key: string) => key }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: mocks.t }) }));
vi.mock('../applicationCatalogApi', () => ({ applicationCatalogApi: { get: mocks.get } }));
const egg = { id: 'approved-egg', name: 'Node', manifest: { id: 'tyravex.discord.nodejs', category: 'discord_bot', catalog: { profiles: [{ id: 'dynamica' }] } } } as ServiceEggOption;
beforeEach(() => { vi.clearAllMocks(); mocks.get.mockResolvedValue({ commit: 'a'.repeat(40), applications: [
  { id: 'dynamica', name: 'Dynamica', platform: 'discord', runtime: 'nodejs', description: 'Dynamic channels', requirements: ['PostgreSQL'], upstreamUrl: 'https://github.com/DynamicaBot/Dynamica-V2', status: 'INSTALLABLE', eggKey: 'tyravex.discord.nodejs', profileId: 'dynamica' },
  { id: 'aoede', name: 'Aoede', platform: 'discord', runtime: 'rust', description: 'Audio bot', requirements: ['Rust installer'], upstreamUrl: 'https://github.com/codetheweb/aoede', status: 'PREVIEW' },
] }); }); afterEach(cleanup);
it('loads on demand and selects only an approved imported Egg containing the profile', async () => {
  const onSelect = vi.fn(); render(<ServiceApplicationCatalog eggs={[egg]} category="discord_bot" onSelect={onSelect} />);
  expect(mocks.get).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'services.profiles.catalog' }));
  const title = await screen.findByRole('heading', { name: 'Dynamica' });
  fireEvent.click(within(title.closest('article')!).getByRole('button'));
  expect(onSelect).toHaveBeenCalledWith(egg, 'dynamica');
  expect(within(screen.getByRole('heading', { name: 'Aoede' }).closest('article')!).getByRole('button').hasAttribute('disabled')).toBe(true);
});
it('shows the import requirement instead of allowing selection when the Egg is unavailable', async () => {
  render(<ServiceApplicationCatalog eggs={[]} category="discord_bot" onSelect={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'services.profiles.catalog' }));
  await screen.findByText('services.profiles.importRequired');
  expect(within(screen.getByRole('heading', { name: 'Dynamica' }).closest('article')!).getByRole('button').hasAttribute('disabled')).toBe(true);
});
