import { ForbiddenException } from '@nestjs/common';
import type { Request } from 'express';
export function nodeBearer(request: Request) {
  // Local development may use a loopback connection; public delivery requires TLS.
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(
    request.socket.remoteAddress ?? '',
  );
  const value = request.headers.authorization;
  if (
    (!request.secure && !local) ||
    typeof value !== 'string' ||
    !/^Bearer [a-f0-9]{64}$/i.test(value)
  )
    throw new ForbiddenException('Agent authentication required');
  return value.slice(7);
}
