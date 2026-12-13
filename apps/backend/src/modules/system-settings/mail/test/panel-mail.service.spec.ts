import nodemailer from 'nodemailer';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import type { ConfigurationRepository } from '../../configuration/configuration.repository';
import type { MailCredentialsService } from '../mail-credentials.service';
import { PanelMailService } from '../panel-mail.service';

jest.mock('nodemailer', () => ({
  __esModule: true,
  default: { createTransport: jest.fn() },
}));
describe('SMTP setup connection verification', () => {
  const previous = {
    key: process.env.PANEL_SECURITY_KEY,
    url: process.env.PANEL_PUBLIC_URL,
  };
  const transport = {
    verify: jest.fn(),
    sendMail: jest.fn(),
    close: jest.fn(),
  };
  const config = {
    ...DEFAULT_CONFIGURATION.mail,
    enabled: true,
    host: 'smtp.example.test',
    username: 'owner@example.test',
    from: 'panel@example.test',
  };
  const configuration = {
    read: jest.fn().mockResolvedValue({ value: config }),
  } as unknown as ConfigurationRepository;
  const credentials = {
    password: jest.fn().mockResolvedValue('test-smtp-password'),
  } as unknown as MailCredentialsService;
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.PANEL_SECURITY_KEY = Buffer.alloc(32, 1).toString('base64');
    process.env.PANEL_PUBLIC_URL = 'https://panel.example.test';
    jest.mocked(nodemailer.createTransport).mockReturnValue(transport as never);
    transport.verify.mockResolvedValue(true);
    transport.sendMail.mockResolvedValue({});
  });
  afterAll(() => {
    if (previous.key === undefined) delete process.env.PANEL_SECURITY_KEY;
    else process.env.PANEL_SECURITY_KEY = previous.key;
    if (previous.url === undefined) delete process.env.PANEL_PUBLIC_URL;
    else process.env.PANEL_PUBLIC_URL = previous.url;
  });
  it('checks SMTP authentication without sending any email and closes the transport', async () => {
    expect(
      await new PanelMailService(configuration, credentials).verifyConnection(),
    ).toEqual({ verified: true });
    expect(transport.verify).toHaveBeenCalledTimes(1);
    expect(transport.sendMail).not.toHaveBeenCalled();
    expect(transport.close).toHaveBeenCalledTimes(1);
  });
  it('returns a bounded error and closes the transport after connection failure', async () => {
    transport.verify.mockRejectedValue(new Error('raw authentication details'));
    await expect(
      new PanelMailService(configuration, credentials).verifyConnection(),
    ).rejects.toThrow('SMTP_CONNECTION_FAILED');
    expect(transport.close).toHaveBeenCalledTimes(1);
  });
  it('uses the encrypted credential provider for normal mail delivery as well', async () => {
    await new PanelMailService(configuration, credentials).sendText(
      'recipient@example.test',
      'Test',
      'Test body',
    );
    expect(nodemailer.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        auth: { user: config.username, pass: 'test-smtp-password' },
        logger: false,
        debug: false,
      }),
    );
    expect(transport.sendMail).toHaveBeenCalledTimes(1);
  });
  it('can verify configured SMTP before enabling delivery while still blocking email sends', async () => {
    const disabled = {
      read: jest
        .fn()
        .mockResolvedValue({ value: { ...config, enabled: false } }),
    } as unknown as ConfigurationRepository;
    const service = new PanelMailService(disabled, credentials);
    expect(await service.verifyConnection()).toEqual({ verified: true });
    await expect(
      service.sendText('owner@example.test', 'Test', 'Test'),
    ).rejects.toThrow('SMTP_CONFIGURATION_REQUIRED');
    expect(transport.sendMail).not.toHaveBeenCalled();
  });
});
