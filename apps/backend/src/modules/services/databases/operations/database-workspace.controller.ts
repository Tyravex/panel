import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { DatabaseWorkspaceService } from './database-workspace.service';
import {
  exactInput,
  taskPermissions,
  text,
} from './database-workspace.contract';
import type { DatabaseTaskKind } from '@shared/types';
import { DatabaseUploadGuard } from './database-upload.guard';
import {
  isDatabaseAdminRequest as administrative,
  type DatabaseActorRequest as ActorRequest,
} from './database-workspace.http';

@Controller([
  'services/:id/databases/:databaseId/workspace',
  'admin/services/:id/databases/:databaseId/workspace',
])
@UseGuards(JwtAuthGuard)
export class DatabaseWorkspaceController {
  constructor(private readonly workspace: DatabaseWorkspaceService) {}
  @Get() @Header('Cache-Control', 'no-store') view(
    @Req() req: ActorRequest,
    @Param('id') service: string,
    @Param('databaseId') id: string,
  ) {
    return this.workspace.view(req.user.id, service, id, administrative(req));
  }
  @Post('browse') @Header('Cache-Control', 'no-store') browse(
    @Req() req: ActorRequest,
    @Param('id') service: string,
    @Param('databaseId') id: string,
    @Body() input: unknown,
  ) {
    return this.workspace.browse(
      req.user.id,
      service,
      id,
      administrative(req),
      input,
    );
  }
  @Post('operations/:kind') @Header('Cache-Control', 'no-store') enqueue(
    @Req() req: ActorRequest,
    @Param('id') service: string,
    @Param('databaseId') id: string,
    @Param('kind') kind: string,
    @Body() input: unknown,
  ) {
    if (!Object.prototype.hasOwnProperty.call(taskPermissions, kind))
      throw new BadRequestException('DATABASE_INPUT_INVALID');
    return this.workspace.enqueue(
      req.user.id,
      service,
      id,
      administrative(req),
      kind as DatabaseTaskKind,
      input,
    );
  }
  @Post('upload')
  @Header('Cache-Control', 'no-store')
  @UseGuards(DatabaseUploadGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 32 * 1024 ** 2, files: 1, fields: 0, parts: 1 },
    }),
  )
  upload(
    @Req() req: ActorRequest,
    @Param('id') service: string,
    @Param('databaseId') id: string,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    if (!file?.buffer) throw new BadRequestException('DATABASE_IMPORT_LIMIT');
    return this.workspace.upload(
      req.user.id,
      service,
      id,
      administrative(req),
      file.buffer,
    );
  }
  @Get('backups/:backupId/download')
  @Header('Cache-Control', 'no-store')
  async download(
    @Req() req: ActorRequest,
    @Res() res: Response,
    @Param('id') service: string,
    @Param('databaseId') id: string,
    @Param('backupId') backupId: string,
  ) {
    const result = await this.workspace.download(
      req.user.id,
      service,
      id,
      backupId,
      administrative(req),
    );
    try {
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(result.backup.bytes));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="database-${result.backup.id}.${result.backup.format === 'sql' ? 'sql' : 'dump'}"`,
      );
      await pipeline(createReadStream(result.file), res);
    } finally {
      await this.workspace.archives.removeTemporary(result.file);
    }
  }
  @Delete('backups/:backupId') @Header('Cache-Control', 'no-store') remove(
    @Req() req: ActorRequest,
    @Param('id') service: string,
    @Param('databaseId') id: string,
    @Param('backupId') backupId: string,
  ) {
    return this.workspace.removeBackup(
      req.user.id,
      service,
      id,
      backupId,
      administrative(req),
    );
  }
  @Patch('schedule') @Header('Cache-Control', 'no-store') schedule(
    @Req() req: ActorRequest,
    @Param('id') service: string,
    @Param('databaseId') id: string,
    @Body() input: unknown,
  ) {
    return this.workspace.schedule(
      req.user.id,
      service,
      id,
      administrative(req),
      input,
    );
  }
  @Patch('policy') @Header('Cache-Control', 'no-store') policy(
    @Req() req: ActorRequest,
    @Param('id') service: string,
    @Param('databaseId') id: string,
    @Body() input: unknown,
  ) {
    if (!administrative(req))
      throw new BadRequestException('DATABASE_INPUT_INVALID');
    return this.workspace.policy(req.user.id, service, id, input);
  }
  @Post('operations/:operationId/resolve')
  @Header('Cache-Control', 'no-store')
  async resolve(
    @Req() req: ActorRequest,
    @Param('id') service: string,
    @Param('databaseId') id: string,
    @Param('operationId') operationId: string,
    @Body() input: unknown,
  ) {
    if (!administrative(req))
      throw new BadRequestException('DATABASE_INPUT_INVALID');
    await this.workspace.requireReady();
    await this.workspace.access(
      req.user.id,
      service,
      id,
      'service:databases:view',
      true,
    );
    const body = exactInput(input, ['confirmation']);
    if (text(body.confirmation) !== operationId)
      throw new BadRequestException('DATABASE_CONFIRMATION_REQUIRED');
    const count = await this.workspace.db
      .$executeRaw`UPDATE "ServiceDatabaseOperation" SET "status"='FAILED',"phase"='REVIEWED',"finishedAt"=now() WHERE "id"=${operationId} AND "databaseId"=${id} AND "status"='UNKNOWN'`;
    await this.workspace.audit(
      this.workspace.db,
      req.user.id,
      service,
      id,
      'SERVICE_DATABASE_OPERATION_REVIEWED',
      operationId,
    );
    return { resolved: count === 1 };
  }
}
