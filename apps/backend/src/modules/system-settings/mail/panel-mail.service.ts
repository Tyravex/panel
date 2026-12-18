import {
  Injectable,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import nodemailer from 'nodemailer';
import { ConfigurationRepository } from '../configuration/configuration.repository';
import { securityKey } from '@/infrastructure/security/secret-vault';
import { MailCredentialsService } from './mail-credentials.service';
import type {
  MailSettings,
  SystemMailConnectionTestResult,
} from '@shared/types';

export function publicPanelUrl() {
  try {
    const url = new URL(process.env.PANEL_PUBLIC_URL ?? '');
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (url.protocol !== 'https:' &&
        !(
          process.env.NODE_ENV !== 'production' &&
          url.protocol === 'http:' &&
          ['localhost', '127.0.0.1'].includes(url.hostname)
        ))
    )
      throw new Error('Invalid URL');
    return url.origin;
  } catch {
    throw new ServiceUnavailableException('PANEL_PUBLIC_URL_REQUIRED');
  }
}
@Injectable()
export class PanelMailService {
  constructor(
    private readonly configuration: ConfigurationRepository,
    @Optional() private readonly credentials?: MailCredentialsService,
  ) {}
  private password(value: MailSettings) {
    if (this.credentials)
      return this.credentials.password(value.host, value.username);
    return Promise.resolve(
      process.env.SMTP_AUTH_HOST === value.host
        ? process.env.SMTP_PASSWORD
        : undefined,
    );
  }
  async readiness() {
    let keyReady = false;
    try {
      securityKey();
      keyReady = true;
    } catch {
      /* Only readiness leaves this module. */
    }
    const { value } = await this.configuration.read('mail');
    let credentialsReady = !value.username;
    if (value.username) {
      try {
        credentialsReady = !!(await this.password(value));
      } catch {
        /* Missing/decryptable credentials never produce an unauthenticated fallback. */
      }
    }
    let publicUrlReady = false;
    try {
      publicPanelUrl();
      publicUrlReady = true;
    } catch {
      /* Never return environment values. */
    }
    return {
      enabled: value.enabled,
      credentialsReady,
      publicUrlReady,
      ready:
        value.enabled &&
        credentialsReady &&
        !!value.host &&
        !!value.from &&
        keyReady,
    };
  }
  private async readyTransport(requireEnabled = true) {
    const { value } = await this.configuration.read('mail');
    securityKey();
    if ((requireEnabled && !value.enabled) || !value.host || !value.from)
      throw new ServiceUnavailableException('SMTP_CONFIGURATION_REQUIRED');
    const password = await this.password(value);
    if (value.username && !password)
      throw new ServiceUnavailableException('SMTP_CONFIGURATION_REQUIRED');
    const transport = nodemailer.createTransport({
      host: value.host,
      port: value.port,
      secure: value.secure,
      requireTLS: !value.secure,
      auth: value.username
        ? { user: value.username, pass: password }
        : undefined,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
      tls: { minVersion: 'TLSv1.2' },
      logger: false,
      debug: false,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    return { transport, from: value.from };
  }
  async verifyConnection(): Promise<SystemMailConnectionTestResult> {
    const { transport } = await this.readyTransport(false);
    try {
      await transport.verify();
      return { verified: true };
    } catch {
      throw new ServiceUnavailableException('SMTP_CONNECTION_FAILED');
    } finally {
      transport.close();
    }
  }
  async sendText(to: string, subject: string, text: string) {
    const { transport, from } = await this.readyTransport();
    try {
      await transport.sendMail({ from, to, subject, text });
    } catch {
      throw new ServiceUnavailableException('SMTP_DELIVERY_FAILED');
    } finally {
      transport.close();
    }
  }
}
