import { ForbiddenException } from '@nestjs/common';
import type { Request } from 'express';

/** Credentials and a current session are independent checks; this helper validates only the HTTP envelope. */
export function agentSessionAuth(req: Request, body: unknown) {
  if (
    !req.secure ||
    typeof req.headers.authorization !== 'string' ||
    !/^Bearer [a-f0-9]{64}$/i.test(req.headers.authorization)
  )
    throw new ForbiddenException('Verified Agent HTTPS required');
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => key !== 'sessionId')
  )
    throw new ForbiddenException('Invalid session');
  const { sessionId } = body as Record<string, unknown>;
  if (
    typeof sessionId !== 'string' ||
    !sessionId.length ||
    sessionId.length > 128
  )
    throw new ForbiddenException('Invalid session');
  return { token: req.headers.authorization.slice(7), sessionId };
}
