import { BadRequestException } from '@nestjs/common';
export function validateValheimEnvironment(values: Record<string, string>) {
  if (!values.VALHEIM_NAME || !values.VALHEIM_WORLD || !values.VALHEIM_PASSWORD)
    throw new BadRequestException('REQUIRED_VARIABLES_MISSING');
  if (
    !values.VALHEIM_NAME.trim() ||
    values.VALHEIM_NAME.length > 64 ||
    /[\r\n\0]/.test(values.VALHEIM_NAME) ||
    !/^[A-Za-z0-9_-]{1,64}$/.test(values.VALHEIM_WORLD) ||
    values.VALHEIM_PASSWORD.length < 5 ||
    values.VALHEIM_PASSWORD.length > 64 ||
    /[\r\n\0]/.test(values.VALHEIM_PASSWORD) ||
    values.VALHEIM_NAME.includes(values.VALHEIM_PASSWORD)
  )
    throw new BadRequestException('VALHEIM_CONFIGURATION_INVALID');
}
