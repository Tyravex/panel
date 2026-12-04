import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { ServiceWorkspaceBroker } from './service-workspace.broker';
import { validateWorkspaceRequest } from './workspace-contract';
import type { HttpRequestContext } from '@/infrastructure/observability/http-request-context';
import { workspaceHttpTiming } from './workspace-http-timing';

type Actor = { user: { id: number } } & HttpRequestContext;
const runtimeReads = [
  'runtime.status',
  'runtime.metrics',
  'runtime.logs',
  'runtime.preflight',
  'runtime.network',
] as const;
type RuntimeRead = (typeof runtimeReads)[number];
function isRuntimeRead(operation: string): operation is RuntimeRead {
  return (runtimeReads as readonly string[]).includes(operation);
}
function command(body: unknown) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => !['operation', 'args'].includes(key))
  )
    throw new BadRequestException('Invalid workspace command');
  const value = body as { operation: string; args?: Record<string, unknown> };
  if (typeof value.operation !== 'string')
    throw new BadRequestException('Operation required');
  return { operation: value.operation, args: value.args ?? {} };
}
const upload = () =>
  FileInterceptor('file', {
    limits: {
      fileSize: 8 * 1024 * 1024,
      files: 1,
      fields: 2,
      parts: 4,
      fieldSize: 1024,
    },
  });
function fileArgs(body: unknown, file?: { buffer: Buffer }) {
  const value = body as Record<string, unknown>;
  if (
    !value ||
    Object.keys(value).some((key) => !['path', 'expectedHash'].includes(key)) ||
    typeof value.path !== 'string' ||
    typeof value.expectedHash !== 'string' ||
    !file
  )
    throw new BadRequestException('File and expected hash required');
  return {
    path: value.path,
    expectedHash: value.expectedHash,
    contentBase64: file.buffer.toString('base64'),
  };
}

@Controller('services/:id/workspace')
@UseGuards(JwtAuthGuard)
export class ServiceWorkspaceController {
  constructor(private readonly broker: ServiceWorkspaceBroker) {}
  @Post('command') @Header('Cache-Control', 'no-store') execute(
    @Req() req: Actor,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const value = command(body);
    if (
      value.operation.startsWith('software.') ||
      value.operation.startsWith('minecraft.')
    )
      throw new ForbiddenException('Use the software workflow');
    validateWorkspaceRequest(value.operation, value.args);
    const timing = workspaceHttpTiming(req, value.operation, id);
    return (
      isRuntimeRead(value.operation)
        ? this.broker.readRuntime(
            req.user.id,
            id,
            value.operation,
            false,
            timing.observe,
          )
        : this.broker.execute(
            req.user.id,
            id,
            value.operation,
            value.args,
            false,
            undefined,
            undefined,
            timing.observe,
          )
    ).then((result) => timing.finish(result));
  }
  @Post('upload') @UseInterceptors(upload()) upload(
    @Req() req: Actor,
    @Param('id') id: string,
    @Body() body: unknown,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    return this.broker.execute(
      req.user.id,
      id,
      'files.write',
      fileArgs(body, file),
    );
  }
  @Get('download') @Header('Cache-Control', 'no-store') async download(
    @Req() req: Actor,
    @Param('id') id: string,
    @Query('path') path: string,
    @Res() response: Response,
    @Query('revision') expectedRevision?: string,
  ) {
    let offset = 0;
    let revision = expectedRevision;
    let total: number | undefined;
    try {
      while (!response.destroyed) {
        let result: Record<string, unknown>;
        try {
          result = await this.broker.execute(
            req.user.id,
            id,
            'files.readChunk',
            {
              path,
              offset,
              ...(revision ? { expectedRevision: revision } : {}),
            },
          );
        } catch (error) {
          if (
            offset === 0 &&
            error instanceof Error &&
            error.message === 'AGENT_FILE_OPERATIONS_UNAVAILABLE'
          ) {
            const legacy = await this.broker.execute(
              req.user.id,
              id,
              'files.read',
              { path },
            );
            response
              .type('application/octet-stream')
              .attachment(path.split('/').pop() || 'file')
              .send(
                Buffer.from(
                  typeof legacy.contentBase64 === 'string'
                    ? legacy.contentBase64
                    : '',
                  'base64',
                ),
              );
            return;
          }
          throw error;
        }
        const bytes = Buffer.from(
          typeof result.contentBase64 === 'string' ? result.contentBase64 : '',
          'base64',
        );
        if (
          !Number.isSafeInteger(result.bytes) ||
          (result.bytes as number) < 0 ||
          (result.bytes as number) > 2 * 1024 * 1024 * 1024 ||
          bytes.length > 4 * 1024 * 1024 ||
          typeof result.revision !== 'string' ||
          (revision && revision !== result.revision) ||
          (total !== undefined && total !== result.bytes)
        )
          throw new BadRequestException('Invalid file chunk');
        revision = result.revision;
        total = result.bytes as number;
        if (!offset) {
          response
            .type('application/octet-stream')
            .attachment(path.split('/').pop() || 'file');
          response.setHeader('Content-Length', total);
        }
        if (offset + bytes.length > total || (!bytes.length && offset < total))
          throw new BadRequestException('Invalid file chunk');
        if (bytes.length && !response.write(bytes))
          await new Promise<void>((resolve) => {
            const done = () => {
              response.off('drain', done);
              response.off('close', done);
              resolve();
            };
            response.once('drain', done);
            response.once('close', done);
          });
        offset += bytes.length;
        if (offset === total) break;
      }
      response.end();
    } catch (error) {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      throw error;
    }
  }
  @Get('backup/:backupId/download')
  @Header('Cache-Control', 'no-store')
  async backup(
    @Req() req: Actor,
    @Param('id') id: string,
    @Param('backupId') backupId: string,
    @Res() response: Response,
  ) {
    let offset = 0;
    try {
      while (!response.destroyed) {
        const result = await this.broker.execute(
          req.user.id,
          id,
          'backup.read',
          { backupId, offset },
        );
        if (!offset) {
          response.setHeader('Content-Type', 'application/gzip');
          response.attachment(`${backupId}.tar.gz`);
        }
        const data = Buffer.from(
          typeof result.contentBase64 === 'string' ? result.contentBase64 : '',
          'base64',
        );
        if (!data.length) break;
        if (!response.write(data))
          await new Promise<void>((resolve) => {
            const done = () => {
              response.off('drain', done);
              response.off('close', done);
              resolve();
            };
            response.once('drain', done);
            response.once('close', done);
          });
        offset += data.length;
        if (result.eof === true) break;
      }
      response.end();
    } catch (error) {
      if (response.headersSent) {
        response.destroy();
        return;
      }
      throw error;
    }
  }
}

@Controller('admin/services/:id/workspace')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminServiceWorkspaceController {
  constructor(private readonly broker: ServiceWorkspaceBroker) {}
  @Post('command')
  @Permissions('service:manage:any')
  @Header('Cache-Control', 'no-store')
  execute(@Req() req: Actor, @Param('id') id: string, @Body() body: unknown) {
    const value = command(body);
    if (
      value.operation.startsWith('software.') ||
      value.operation.startsWith('minecraft.')
    )
      throw new ForbiddenException('Use the software workflow');
    validateWorkspaceRequest(value.operation, value.args);
    const timing = workspaceHttpTiming(req, value.operation, id);
    return (
      isRuntimeRead(value.operation)
        ? this.broker.readRuntime(
            req.user.id,
            id,
            value.operation,
            true,
            timing.observe,
          )
        : this.broker.execute(
            req.user.id,
            id,
            value.operation,
            value.args,
            true,
            undefined,
            undefined,
            timing.observe,
          )
    ).then((result) => timing.finish(result));
  }
  @Post('upload')
  @Permissions('service:manage:any')
  @UseInterceptors(upload())
  upload(
    @Req() req: Actor,
    @Param('id') id: string,
    @Body() body: unknown,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    return this.broker.execute(
      req.user.id,
      id,
      'files.write',
      fileArgs(body, file),
      true,
    );
  }
}

@Controller('agent/nodes/:nodeId/workspace/:requestId')
export class AgentWorkspaceController {
  constructor(private readonly broker: ServiceWorkspaceBroker) {}
  private auth(req: Request, body: unknown) {
    if (
      !req.secure ||
      typeof req.headers.authorization !== 'string' ||
      !/^Bearer [a-f0-9]{64}$/i.test(req.headers.authorization)
    )
      throw new ForbiddenException('Verified Agent HTTPS required');
    const value = body as Record<string, unknown>;
    if (
      !value ||
      Object.keys(value).some((key) => key !== 'sessionId') ||
      typeof value.sessionId !== 'string' ||
      value.sessionId.length > 128
    )
      throw new ForbiddenException('Invalid session');
    return {
      token: req.headers.authorization.slice(7),
      sessionId: value.sessionId,
    };
  }
  @Post('request') @Header('Cache-Control', 'no-store') request(
    @Req() req: Request,
    @Param('nodeId') nodeId: string,
    @Param('requestId') id: string,
    @Body() body: unknown,
  ) {
    const auth = this.auth(req, body);
    return this.broker.deliver(nodeId, auth.token, auth.sessionId, id);
  }
  @Post('progress')
  @UseInterceptors(
    FileInterceptor('result', {
      limits: { fileSize: 1024, files: 1, fields: 1, parts: 3, fieldSize: 256 },
    }),
  )
  @Header('Cache-Control', 'no-store')
  progress(
    @Req() req: Request,
    @Param('nodeId') nodeId: string,
    @Param('requestId') id: string,
    @Body() body: unknown,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    const auth = this.auth(req, body);
    let result: unknown;
    try {
      result = JSON.parse(file?.buffer.toString('utf8') ?? '');
    } catch {
      throw new BadRequestException('Invalid software progress');
    }
    if (!result || typeof result !== 'object' || Array.isArray(result))
      throw new BadRequestException('Invalid software progress');
    return this.broker.progress(
      nodeId,
      auth.token,
      auth.sessionId,
      id,
      result as Record<string, unknown>,
    );
  }
  @Post('result')
  @UseInterceptors(
    FileInterceptor('result', {
      limits: {
        fileSize: 12 * 1024 * 1024,
        files: 1,
        fields: 1,
        parts: 3,
        fieldSize: 256,
      },
    }),
  )
  @Header('Cache-Control', 'no-store')
  result(
    @Req() req: Request,
    @Param('nodeId') nodeId: string,
    @Param('requestId') id: string,
    @Body() body: unknown,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    const auth = this.auth(req, body);
    let result: unknown;
    try {
      result = JSON.parse(file?.buffer.toString('utf8') ?? '');
    } catch {
      throw new BadRequestException('Invalid workspace result');
    }
    if (
      !result ||
      typeof result !== 'object' ||
      Array.isArray(result) ||
      Object.keys(result).some(
        (key) => !['ok', 'data', 'error'].includes(key),
      ) ||
      typeof (result as { ok?: unknown }).ok !== 'boolean'
    )
      throw new BadRequestException('Invalid workspace result');
    return this.broker.complete(
      nodeId,
      auth.token,
      auth.sessionId,
      id,
      result as Record<string, unknown>,
    );
  }
}
