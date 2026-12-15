// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import enResource from '@/shared/i18n/locales/en/setup.json';
const en = enResource.setup;
import plResource from '@/shared/i18n/locales/pl/setup.json';
const pl = plResource.setup;
import { SetupPage } from '../ui/SetupPage';
import { SetupBoundary } from '../ui/SetupBoundary';
const mocks = vi.hoisted(() => ({ checks: vi.fn(), finish: vi.fn(), status: vi.fn() }));
vi.mock('../api/setup.api', () => ({ setupChecks: mocks.checks, finishSetup: mocks.finish, setupStatus: mocks.status }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({
        t: (key: string) => (en as Record<string, unknown>)[key] ?? key,
        i18n: { resolvedLanguage: 'en', changeLanguage: vi.fn() },
    }) }));
vi.mock('@/shared/ui/timezone-select/TimezoneSelect', () => ({ TimezoneSelect: ({ value, onChange }: {
        value: string;
        onChange: (value: string) => void;
    }) => <select aria-label="Time zone" value={value} onChange={event => onChange(event.target.value)}><option>UTC</option><option>Europe/Warsaw</option></select> }));
beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    mocks.checks.mockResolvedValue({ ready: true, checks: [{ key: 'database', status: 'passed' }] });
    mocks.finish.mockResolvedValue({ completed: true });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
async function environment() {
    fireEvent.change(screen.getByLabelText(en.token), { target: { value: 'ab'.repeat(32) } });
    fireEvent.click(screen.getByRole('button', { name: en.check }));
    await screen.findByText(en.passed);
    fireEvent.click(screen.getByRole('button', { name: en.next }));
}
function account() {
    fireEvent.change(screen.getByLabelText(en.username), { target: { value: 'first-owner' } });
    fireEvent.change(screen.getByLabelText(en.email), { target: { value: 'owner@example.test' } });
    fireEvent.change(screen.getByLabelText(en.password), { target: { value: 'test-password-only' } });
    fireEvent.change(screen.getByLabelText(en.confirmPassword), { target: { value: 'test-password-only' } });
    fireEvent.click(screen.getByRole('button', { name: en.next }));
}
it('requires environment checks and matching passwords before advancing', async () => {
    render(<SetupPage />);
    expect((screen.getByRole('button', { name: en.next }) as HTMLButtonElement).disabled).toBe(true);
    await environment();
    fireEvent.change(screen.getByLabelText(en.username), { target: { value: 'owner' } });
    fireEvent.change(screen.getByLabelText(en.email), { target: { value: 'owner@example.test' } });
    fireEvent.change(screen.getByLabelText(en.password), { target: { value: 'test-password-only' } });
    fireEvent.change(screen.getByLabelText(en.confirmPassword), { target: { value: 'different-password' } });
    fireEvent.click(screen.getByRole('button', { name: en.next }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', en.invalid);
    expect(mocks.finish).not.toHaveBeenCalled();
});
it('submits the reviewed settings with a separate token and keeps secrets out of the review and browser storage', async () => {
    render(<SetupPage />);
    await environment();
    account();
    fireEvent.change(screen.getByLabelText('Time zone'), { target: { value: 'Europe/Warsaw' } });
    fireEvent.click(screen.getByRole('button', { name: en.next }));
    expect((screen.getByLabelText(en.registration) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: en.next }));
    expect(screen.queryByText('test-password-only')).toBeNull();
    expect(screen.queryByText('ab'.repeat(32))).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en.install }));
    await screen.findByRole('heading', { name: en.complete });
    expect(mocks.finish).toHaveBeenCalledWith('ab'.repeat(32), expect.objectContaining({
        defaultRole: 'User', registrationEnabled: false, timeZone: 'Europe/Warsaw', owner: expect.objectContaining({ username: 'first-owner' }),
    }));
    expect(localStorage.length).toBe(0);
});
it('does not render regular authenticated application content while setup is required', async () => {
    mocks.status.mockResolvedValue({ required: true, ready: false, defaultLanguage: 'en', timeZone: 'UTC' });
    render(<SetupBoundary><div>private application</div></SetupBoundary>);
    await screen.findByRole('heading', { name: en.title });
    expect(screen.queryByText('private application')).toBeNull();
});
it('reconciles an uncertain completion response without replaying the account creation request', async () => {
    mocks.finish.mockRejectedValueOnce(new Error('response lost'));
    mocks.status.mockResolvedValue({ required: false, ready: true, defaultLanguage: 'pl', timeZone: 'UTC' });
    render(<SetupPage />);
    await environment();
    account();
    fireEvent.click(screen.getByRole('button', { name: en.next }));
    fireEvent.click(screen.getByRole('button', { name: en.next }));
    fireEvent.click(screen.getByRole('button', { name: en.install }));
    await screen.findByRole('heading', { name: en.complete });
    expect(mocks.finish).toHaveBeenCalledTimes(1);
});
it('shows a retryable connection error instead of opening the normal app on an unknown setup state', async () => {
    mocks.status.mockRejectedValue(new Error('offline'));
    render(<SetupBoundary><div>private application</div></SetupBoundary>);
    await screen.findByRole('alert');
    expect(screen.queryByText('private application')).toBeNull();
    expect(screen.getByRole('button', { name: en.retry })).toBeTruthy();
});
it('keeps Polish and English first-run labels complete and free of replacement characters', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(pl).sort());
    expect(new Set(Object.keys(en).map(key => key.toLowerCase())).size).toBe(Object.keys(en).length);
    expect(pl.steps).toHaveLength(en.steps.length);
    expect(JSON.stringify(pl)).not.toMatch(/\uFFFD|\p{L}\?\p{L}/u);
});
it('invalidates readiness when the private installation code changes', async () => {
    render(<SetupPage />);
    await environment();
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    fireEvent.click(screen.getByRole('button', { name: en.changeCode }));
    fireEvent.change(screen.getByLabelText(en.token), { target: { value: 'cd'.repeat(32) } });
    expect((screen.getByRole('button', { name: en.next }) as HTMLButtonElement).disabled).toBe(true);
});
it('leaves every optional post-login action off until the Owner chooses it', async () => {
    render(<SetupPage />);
    await environment();
    account();
    fireEvent.click(screen.getByRole('button', { name: en.next }));
    for (const label of [en.optional_smtp, en.optional_mfa, en.optional_officialAddons])
        expect((screen.getByLabelText(label) as HTMLInputElement).checked).toBe(false);
    expect(mocks.finish).not.toHaveBeenCalled();
});
