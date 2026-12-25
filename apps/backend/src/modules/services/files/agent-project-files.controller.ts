import {
  Body,
  Controller,
  ForbiddenException,
  Header,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { AgentProjectFilesService } from './agent-project-files.service';

@Controller('agent/nodes/:nodeId/project-files')
export class AgentProjectFilesController {
  constructor(private readonly files: AgentProjectFilesService) {}
  @Post()
  @Header('Cache-Control', 'no-store')
  deliver(
    @Param('nodeId') nodeId: string,
    @Req() req: Request,
    @Body() body: unknown,
  ) {
    if (
      !req.secure ||
      typeof req.headers.authorization !== 'string' ||
      !/^Bearer [a-f0-9]{64}$/i.test(req.headers.authorization)
    )
      throw new ForbiddenException(
        'Verified HTTPS and Agent authentication required',
      );
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).some((key) => !['commandId', 'sessionId'].includes(key))
    )
      throw new ForbiddenException('Invalid project delivery binding');
    const { commandId, sessionId } = body as Record<string, unknown>;
    if (
      typeof commandId !== 'string' ||
      !commandId ||
      commandId.length > 128 ||
      typeof sessionId !== 'string' ||
      !sessionId ||
      sessionId.length > 128
    )
      throw new ForbiddenException('Invalid project delivery binding');
    return this.files.deliver(
      nodeId,
      req.headers.authorization.slice(7),
      commandId,
      sessionId,
    );
  }
}
