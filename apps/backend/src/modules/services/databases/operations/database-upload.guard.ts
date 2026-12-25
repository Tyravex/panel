import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { DatabaseWorkspaceService } from './database-workspace.service';
import {
  isDatabaseAdminRequest,
  type DatabaseActorRequest,
} from './database-workspace.http';

@Injectable()
export class DatabaseUploadGuard implements CanActivate {
  constructor(private readonly workspace: DatabaseWorkspaceService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<DatabaseActorRequest>();
    const res = context.switchToHttp().getResponse<Response>();
    await this.workspace.access(
      req.user.id,
      String(req.params.id),
      String(req.params.databaseId),
      'service:databases:import',
      isDatabaseAdminRequest(req),
    );
    await this.workspace.requireReady();
    // Authorize and reserve before Multer allocates the upload buffer.
    const release = this.workspace.admission.enter(`upload:${req.user.id}`);
    res.once('finish', release);
    res.once('close', release);
    req.once('aborted', release);
    return true;
  }
}
