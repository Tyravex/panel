import type { Request } from 'express';
export type DatabaseActorRequest = Request & { user: { id: number } };
export const isDatabaseAdminRequest = (req: Request) =>
  req.path.startsWith('/admin/services/');
