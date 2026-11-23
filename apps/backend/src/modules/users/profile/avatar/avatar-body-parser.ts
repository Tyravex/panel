import { raw, type RequestHandler } from 'express';
import { AVATAR_UPLOAD_LIMIT } from './avatar-image';
const parse = raw({
  limit: AVATAR_UPLOAD_LIMIT,
  type: (request) =>
    request.url?.split('?')[0] === '/user/avatar' &&
    /^(image\/(png|jpeg|webp)|application\/octet-stream)(;|$)/i.test(
      request.headers['content-type'] ?? '',
    ),
});
export const avatarBodyParser: RequestHandler = (req, res, next) =>
  parse(req, res, next);
