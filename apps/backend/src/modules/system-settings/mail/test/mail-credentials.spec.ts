import type { PrismaService } from '@/prisma/prisma.service';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import { decryptSecuritySecret } from '@/infrastructure/security/secret-vault';
import { MailCredentialsService } from '../mail-credentials.service';

describe('host-bound SMTP credential vault', () => {
  const saved = {
    key: process.env.PANEL_SECURITY_KEY,
    password: process.env.SMTP_PASSWORD,
    host: process.env.SMTP_AUTH_HOST,
  };
  const state = () => {
    let row: {
      host: string;
      username: string;
      encryptedPassword: string;
    } | null = null;
    const audit = jest.fn().mockResolvedValue({});
    const config = {
      ...DEFAULT_CONFIGURATION.mail,
      host: 'smtp.example.test',
      username: 'owner@example.test',
    };
    const credentials = {
      findUnique: jest.fn().mockImplementation(() => Promise.resolve(row)),
      upsert: jest.fn().mockImplementation((input: { create: typeof row }) => {
        row = input.create;
        return Promise.resolve(row);
      }),
      deleteMany: jest.fn().mockImplementation(() => {
        const count = row ? 1 : 0;
        row = null;
        return Promise.resolve({ count });
      }),
    };
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      panelMailCredential: credentials,
      systemConfiguration: {
        findUnique: jest.fn().mockResolvedValue({ value: config }),
      },
      adminAuditLog: { create: audit },
    };
    const db = {
      ...tx,
      $transaction: (action: (value: typeof tx) => unknown) => action(tx),
    } as unknown as PrismaService;
    return {
      vault: new MailCredentialsService(db),
      credentials,
      audit,
      row: () => row,
      config,
    };
  };
  beforeEach(() => {
    process.env.PANEL_SECURITY_KEY = Buffer.alloc(32, 7).toString('base64');
    delete process.env.SMTP_PASSWORD;
    delete process.env.SMTP_AUTH_HOST;
  });
  afterAll(() => {
    for (const [key, value] of [
      ['PANEL_SECURITY_KEY', saved.key],
      ['SMTP_PASSWORD', saved.password],
      ['SMTP_AUTH_HOST', saved.host],
    ])
      if (value === undefined) delete process.env[key!];
      else process.env[key!] = value;
  });
  const actor = { id: 1, username: 'owner' };
  it('encrypts credentials without returning or auditing the password', async () => {
    const sample = state();
    const result = await sample.vault.save(
      'smtp.example.test',
      'owner@example.test',
      'test-smtp-password-only',
      actor,
    );
    expect(result).toEqual({ configured: true, source: 'stored' });
    expect(sample.row()?.encryptedPassword).not.toContain(
      'test-smtp-password-only',
    );
    expect(
      decryptSecuritySecret(
        sample.row()!.encryptedPassword,
        'smtp:smtp.example.test:owner@example.test',
      ),
    ).toBe('test-smtp-password-only');
    expect(JSON.stringify(sample.audit.mock.calls)).not.toContain(
      'test-smtp-password-only',
    );
    expect(
      await sample.vault.status('smtp.example.test', 'owner@example.test'),
    ).toEqual(result);
  });
  it('never sends stored credentials to another host or another username', async () => {
    const sample = state();
    await sample.vault.save(
      'smtp.example.test',
      'owner@example.test',
      'test-password',
      actor,
    );
    expect(
      await sample.vault.password('other.example.test', 'owner@example.test'),
    ).toBeUndefined();
    expect(
      await sample.vault.password('smtp.example.test', 'other@example.test'),
    ).toBeUndefined();
  });
  it('rejects a stale mail configuration before changing credentials', async () => {
    const sample = state();
    await expect(
      sample.vault.save(
        'old.example.test',
        'owner@example.test',
        'test-password',
        actor,
      ),
    ).rejects.toThrow('SMTP_CONFIGURATION_CHANGED');
    expect(sample.credentials.upsert).not.toHaveBeenCalled();
    expect(sample.audit).not.toHaveBeenCalled();
  });
  it('keeps bounded legacy environment credentials working before the additive migration', async () => {
    const sample = state();
    sample.credentials.findUnique.mockRejectedValue({ code: 'P2021' });
    process.env.SMTP_AUTH_HOST = 'smtp.example.test';
    process.env.SMTP_PASSWORD = 'legacy-test-password';
    expect(
      await sample.vault.password('smtp.example.test', 'owner@example.test'),
    ).toBe('legacy-test-password');
    expect(
      await sample.vault.password('other.example.test', 'owner@example.test'),
    ).toBeUndefined();
  });
  it('removes stored credentials while reporting any remaining environment source honestly', async () => {
    const sample = state();
    await sample.vault.save(
      'smtp.example.test',
      'owner@example.test',
      'stored-test-password',
      actor,
    );
    process.env.SMTP_AUTH_HOST = 'smtp.example.test';
    process.env.SMTP_PASSWORD = 'legacy-test-password';
    await sample.vault.remove(actor);
    expect(
      await sample.vault.status('smtp.example.test', 'owner@example.test'),
    ).toEqual({ configured: true, source: 'environment' });
  });
});
