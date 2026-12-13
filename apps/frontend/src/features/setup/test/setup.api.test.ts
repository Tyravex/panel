import { beforeEach, expect, it, vi } from 'vitest';
import { finishSetup, setupChecks, setupStatus } from '../api/setup.api';
const mock = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/shared/api/client', () => ({ api: { defaults: { baseURL: 'http://localhost:3000' } } }));
vi.mock('axios', () => ({ default: {
        create: () => mock,
        isAxiosError: (value: unknown) => !!value && typeof value === 'object' && 'isAxiosError' in value && value.isAxiosError === true,
    } }));
beforeEach(() => vi.resetAllMocks());
it('treats a legacy missing endpoint as a closed setup without enabling installation', async () => {
    mock.get.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });
    expect(await setupStatus()).toEqual({ required: false, ready: true, defaultLanguage: 'en', timeZone: '' });
});
it.each([401, 500, 503])('propagates status %s rather than guessing that setup is complete', async (status) => {
    const failure = { isAxiosError: true, response: { status } };
    mock.get.mockRejectedValue(failure);
    await expect(setupStatus()).rejects.toBe(failure);
});
it('rejects malformed or HTML setup responses', async () => {
    mock.get.mockResolvedValue({ data: '<html>wrong proxy</html>' });
    await expect(setupStatus()).rejects.toThrow('Invalid setup status');
});
it('uses a per-request token header without persisting it in public status requests', async () => {
    mock.get.mockResolvedValueOnce({ data: { ready: true, checks: [] } }).mockResolvedValueOnce({ data: { required: true, ready: false, defaultLanguage: 'en', timeZone: 'UTC' } });
    mock.post.mockResolvedValue({ data: { completed: true } });
    const token = 'ab'.repeat(32);
    await setupChecks(token);
    await setupStatus();
    expect(mock.get).toHaveBeenLastCalledWith('/setup/status', { signal: undefined });
    const input = { owner: { username: 'owner', email: 'owner@example.test', password: 'test-password-only' },
        panelName: 'Tyravex', language: 'en' as const, timeZone: 'UTC', defaultRole: 'User' as const, registrationEnabled: false };
    await finishSetup(token, input);
    expect(mock.post).toHaveBeenCalledWith('/setup/complete', input, { timeout: 70000, headers: { 'X-Tyravex-Setup-Token': token } });
});
