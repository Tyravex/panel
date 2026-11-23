import { BadRequestException } from '@nestjs/common';

export function validatePasswordChange(raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new BadRequestException('INVALID_PASSWORD_INPUT');
  const body = raw as Record<string, unknown>;
  if (
    Object.keys(body).some(
      (key) => !['currentPassword', 'newPassword'].includes(key),
    ) ||
    typeof body.currentPassword !== 'string' ||
    !body.currentPassword ||
    body.currentPassword.length > 128 ||
    typeof body.newPassword !== 'string' ||
    body.newPassword.length < 12 ||
    body.newPassword.length > 128 ||
    Buffer.byteLength(body.newPassword, 'utf8') > 72
  )
    throw new BadRequestException('INVALID_PASSWORD_INPUT');
  return {
    currentPassword: body.currentPassword,
    newPassword: body.newPassword,
  };
}
