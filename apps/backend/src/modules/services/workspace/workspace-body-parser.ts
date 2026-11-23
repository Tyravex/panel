import { json, type RequestHandler } from 'express';
// File editor content is base64; keep the larger body limit scoped to workspace commands.
const scopedParser = json({
  limit: 12 * 1024 * 1024,
  inflate: false,
  type: (req) =>
    /^\/(?:admin\/)?services\/[^/]+\/workspace\/command(?:\?|$)/.test(
      req.url ?? '',
    ) && req.headers['content-type']?.split(';')[0] === 'application/json',
});
// Keep a distinct middleware name so Nest also registers its default JSON parser.
export const workspaceBodyParser: RequestHandler = (req, res, next) =>
  scopedParser(req, res, next);
