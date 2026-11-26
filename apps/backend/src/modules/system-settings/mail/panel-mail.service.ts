import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { ConfigurationRepository } from '../configuration/configuration.repository';
import { securityKey } from '@/infrastructure/security/secret-vault';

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
  constructor(private readonly configuration: ConfigurationRepository) {}
  async readiness() {
    let keyReady = false;
    try {
      securityKey();
      keyReady = true;
    } catch {
      /* Only readiness leaves this module. */
    }
    const { value } = await this.configuration.read('mail');
    const credentialsReady =
      !value.username ||
      (!!process.env.SMTP_PASSWORD &&
        process.env.SMTP_AUTH_HOST === value.host);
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
  async sendText(to: string, subject: string, text: string) {
    const { value } = await this.configuration.read('mail');
    if (!(await this.readiness()).ready)
      throw new ServiceUnavailableException('SMTP_CONFIGURATION_REQUIRED');
    const transport = nodemailer.createTransport({
      host: value.host,
      port: value.port,
      secure: value.secure,
      requireTLS: !value.secure,
      auth: value.username
        ? { user: value.username, pass: process.env.SMTP_PASSWORD }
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
    try {
      await transport.sendMail({ from: value.from, to, subject, text });
    } catch {
      throw new ServiceUnavailableException('SMTP_DELIVERY_FAILED');
    } finally {
      transport.close();
    }
  }
}
