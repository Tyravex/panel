import { json, type RequestHandler } from 'express';

// Only the icon upload accepts a base64 image beyond Nest's normal JSON limit.
const parse = json({
  limit: 7 * 1024 * 1024,
  inflate: false,
  type: (request) =>
    /^\/(?:admin\/)?services\/[^/]+\/minecraft-tools\/icon\.save(?:\?|$)/.test(
      request.url ?? '',
    ) && request.headers['content-type']?.split(';')[0] === 'application/json',
});
export const minecraftToolsBodyParser: RequestHandler = (
  request,
  response,
  next,
) => parse(request, response, next);
