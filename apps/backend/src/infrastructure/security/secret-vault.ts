import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';

export function securityKey(): Buffer {
  const raw = process.env.PANEL_SECURITY_KEY ?? '';
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32 || key.toString('base64') !== raw)
    throw new ServiceUnavailableException('SECURITY_KEY_REQUIRED');
  return key;
}
export function encryptSecuritySecret(value: string, purpose: string): string {
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', securityKey(), iv);
  cipher.setAAD(Buffer.from(purpose));
  const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data]
    .map((part) => part.toString('base64url'))
    .join('.');
}
export function decryptSecuritySecret(value: string, purpose: string): string {
  try {
    const parts = value.split('.');
    if (parts.length !== 3) throw new Error('Invalid encrypted secret');
    const [iv, tag, data] = parts.map((part) => Buffer.from(part, 'base64url'));
    if (iv.length !== 12 || tag.length !== 16)
      throw new Error('Invalid encrypted secret');
    const decipher = createDecipheriv('aes-256-gcm', securityKey(), iv);
    decipher.setAAD(Buffer.from(purpose));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString(
      'utf8',
    );
  } catch {
    throw new ServiceUnavailableException('SECURITY_SECRET_UNAVAILABLE');
  }
}
