import type { ConfigurationRepository } from '@/modules/system-settings/configuration/configuration.repository';
import type { MailCredentialsService } from '@/modules/system-settings/mail/mail-credentials.service';
import type { PanelMailService } from '@/modules/system-settings/mail/panel-mail.service';
import type { SensitiveActionsService } from '@/modules/auth/security/sensitive-actions.service';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import { SetupSecurityController } from '../setup-security.controller';

describe('explicit setup security actions', () => {
  const originalKey = process.env.PANEL_SECURITY_KEY;
  afterAll(() => {
    if (originalKey === undefined) delete process.env.PANEL_SECURITY_KEY;
    else process.env.PANEL_SECURITY_KEY = originalKey;
  });
  const actor = { user: { id: 5, username: 'test-owner' } };
  function fixture() {
    const configuration = {
      read: jest.fn().mockResolvedValue({
        value: { ...DEFAULT_CONFIGURATION.security, requireAdminMfa: false },
        version: 3,
      }),
      save: jest.fn().mockResolvedValue({ version: 4 }),
    };
    const credentials = { save: jest.fn(), remove: jest.fn() };
    const sensitive = {
      verifyPassword: jest.fn().mockResolvedValue(undefined),
    };
    const mail = {
      verifyConnection: jest.fn().mockResolvedValue({ verified: true }),
    };
    return {
      configuration,
      credentials,
      sensitive,
      mail,
      controller: new SetupSecurityController(
        configuration as unknown as ConfigurationRepository,
        credentials as unknown as MailCredentialsService,
        sensitive as unknown as SensitiveActionsService,
        mail as unknown as PanelMailService,
      ),
    };
  }
  it('only enables enrollment after password proof and preserves policy with optimistic version checking', async () => {
    process.env.PANEL_SECURITY_KEY = Buffer.alloc(32, 3).toString('base64');
    const { controller, configuration, sensitive } = fixture();
    await controller.mfaEnrollment(
      { confirmationPassword: 'test-password', expectedVersion: 3 },
      actor,
    );
    expect(sensitive.verifyPassword).toHaveBeenCalledWith(5, 'test-password');
    expect(configuration.save).toHaveBeenCalledWith(
      'security',
      {
        ...DEFAULT_CONFIGURATION.security,
        requireAdminMfa: false,
        mfaEnabled: true,
      },
      3,
      actor.user,
    );
    expect(sensitive.verifyPassword.mock.invocationCallOrder[0]).toBeLessThan(
      configuration.save.mock.invocationCallOrder[0],
    );
  });
  it('rejects injected policy and invalid versions before any mutation', async () => {
    const { controller, configuration } = fixture();
    await expect(
      controller.mfaEnrollment(
        {
          confirmationPassword: 'test-password',
          expectedVersion: 3,
          requireAdminMfa: true,
        },
        actor,
      ),
    ).rejects.toThrow('SETUP_SECURITY_INPUT_INVALID');
    await expect(
      controller.mfaEnrollment(
        { confirmationPassword: 'test-password', expectedVersion: -1 },
        actor,
      ),
    ).rejects.toThrow('INVALID_CONFIGURATION_VERSION');
    expect(configuration.save).not.toHaveBeenCalled();
  });
  it('does not contact SMTP or persist credentials when password proof fails', async () => {
    const { controller, sensitive, credentials, mail } = fixture();
    sensitive.verifyPassword.mockRejectedValue(
      new Error('PASSWORD_CONFIRMATION_FAILED'),
    );
    await expect(
      controller.smtpVerify({ confirmationPassword: 'incorrect' }, actor),
    ).rejects.toThrow('PASSWORD_CONFIRMATION_FAILED');
    await expect(
      controller.smtpSave(
        {
          host: 'smtp.example.test',
          username: 'test',
          password: 'secret',
          confirmationPassword: 'incorrect',
        },
        actor,
      ),
    ).rejects.toThrow('PASSWORD_CONFIRMATION_FAILED');
    expect(mail.verifyConnection).not.toHaveBeenCalled();
    expect(credentials.save).not.toHaveBeenCalled();
  });
});
