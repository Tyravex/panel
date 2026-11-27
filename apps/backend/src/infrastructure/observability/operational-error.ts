const ERROR_TYPES = new Set([
  'Error',
  'TypeError',
  'RangeError',
  'AggregateError',
  'DriverAdapterError',
  'PrismaClientKnownRequestError',
  'PrismaClientUnknownRequestError',
  'PrismaClientInitializationError',
  'PrismaClientRustPanicError',
  'PrismaClientValidationError',
  'ConflictException',
  'BadRequestException',
  'ForbiddenException',
  'ServiceUnavailableException',
  'NotFoundException',
]);
const NETWORK_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
  'ENOTFOUND',
  'EAI_AGAIN',
]);
const DOMAIN_CODES = new Set([
  'INSTALL_CONTRACT_V2_REQUIRED',
  'METRICS_BUSY',
  'METRICS_STOPPED',
  'WORKSPACE_TIMEOUT',
  'AGENT_WORKSPACE_UNAVAILABLE',
]);
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {};
}
function knownCode(value: unknown): string | undefined {
  return typeof value === 'string' &&
    (/^P\d{4}$/.test(value) ||
      /^(08|22|23|40|53|55|57|58)[A-Z0-9]{3}$/.test(value) ||
      NETWORK_CODES.has(value) ||
      DOMAIN_CODES.has(value))
    ? value
    : undefined;
}

/** Never log exception messages, stacks, SQL, connection strings or arbitrary metadata. */
export function operationalError(error: unknown) {
  const value = record(error);
  const cause = record(value.cause);
  return {
    errorType:
      typeof value.name === 'string' && ERROR_TYPES.has(value.name)
        ? value.name
        : 'UnknownError',
    errorCode:
      knownCode(value.code) ??
      knownCode(value.errorCode) ??
      knownCode(cause.code) ??
      knownCode(cause.originalCode) ??
      knownCode(value.message) ??
      'UNCLASSIFIED',
  };
}

export function operationalId(value: unknown): string | null {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value)
    ? value
    : null;
}
