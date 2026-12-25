import { BadRequestException } from '@nestjs/common';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const sftpSecret = () => randomBytes(32).toString('base64url');
export const sftpHash = (id: string, secret: string) =>
  createHash('sha256')
    .update('tyravex:sftp:v1:' + id + ':' + secret)
    .digest('hex');
export function sftpSecretMatches(id: string, secret: string, stored: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(secret) || !/^[a-f0-9]{64}$/.test(stored))
    return false;
  return timingSafeEqual(
    Buffer.from(sftpHash(id, secret), 'hex'),
    Buffer.from(stored, 'hex'),
  );
}
export function sftpInput(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new BadRequestException('SERVICE_SFTP_INVALID');
  const v = input as Record<string, unknown>;
  if (
    Object.keys(v).sort().join(',') !== 'label,secrets,ttlMinutes,writable' ||
    typeof v.label !== 'string' ||
    v.label.trim().length < 1 ||
    v.label.length > 80 ||
    // eslint-disable-next-line no-control-regex -- Reject literal control bytes in untrusted input.
    /[\x00-\x1f\x7f]/.test(v.label) ||
    typeof v.writable !== 'boolean' ||
    typeof v.secrets !== 'boolean' ||
    !Number.isInteger(v.ttlMinutes) ||
    (v.ttlMinutes as number) < 1 ||
    (v.ttlMinutes as number) > 60
  )
    throw new BadRequestException('SERVICE_SFTP_INVALID');
  return {
    label: v.label.trim(),
    writable: v.writable,
    secrets: v.secrets,
    ttlMinutes: v.ttlMinutes as number,
  };
}
export function sftpEndpoint(nodeId: string | null) {
  try {
    const raw = process.env.SERVICE_SFTP_ENDPOINTS ?? '{}';
    if (raw.length > 32768 || !nodeId) return null;
    const endpoints: unknown = JSON.parse(raw);
    if (
      !endpoints ||
      typeof endpoints !== 'object' ||
      Array.isArray(endpoints) ||
      !Object.prototype.hasOwnProperty.call(endpoints, nodeId)
    )
      return null;
    const entry = (endpoints as Record<string, unknown>)[nodeId];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry))
      return null;
    const v = entry as Record<string, unknown>;
    if (
      !v ||
      v.enabled !== true ||
      typeof v.host !== 'string' ||
      !/^[a-zA-Z0-9.:-]{1,253}$/.test(v.host) ||
      typeof v.port !== 'number' ||
      !Number.isInteger(v.port) ||
      v.port < 1 ||
      v.port > 65535 ||
      typeof v.hostKeyFingerprint !== 'string' ||
      !/^SHA256:[A-Za-z0-9+/]{43}$/.test(v.hostKeyFingerprint)
    )
      return null;
    return {
      enabled: true as const,
      host: v.host,
      port: v.port,
      hostKeyFingerprint: v.hostKeyFingerprint,
    };
  } catch {
    return null;
  }
}
