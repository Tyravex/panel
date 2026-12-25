import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsISO8601, IsString, Length } from 'class-validator';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { ServiceProjectFilesService } from './service-project-files.service';
import { MAX_PROJECT_FILE_BYTES } from './project-files.manifest';

class FileMutationDto {
  @IsString() @Length(1, 200) path!: string;
  @IsISO8601() expectedUpdatedAt!: string;
}
const fileUpload = () =>
  FileInterceptor('file', {
    limits: {
      fileSize: MAX_PROJECT_FILE_BYTES,
      files: 1,
      fields: 2,
      fieldSize: 512,
      parts: 4,
    },
  });
function requireFile(file?: { buffer: Buffer }) {
  if (!file) throw new BadRequestException('Select a project file');
  return file.buffer;
}
type ActorRequest = { user: { id: number } };

@Controller('services/:id/project-files')
@UseGuards(JwtAuthGuard)
export class ServiceProjectFilesController {
  constructor(private readonly files: ServiceProjectFilesService) {}
  @Get() get(@Req() req: ActorRequest, @Param('id') id: string) {
    return this.files.get(req.user.id, id);
  }
  @Post('upload') @UseInterceptors(fileUpload()) upload(
    @Req() req: ActorRequest,
    @Param('id') id: string,
    @Body() body: FileMutationDto,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    return this.files.change(
      req.user.id,
      id,
      body.path,
      body.expectedUpdatedAt,
      requireFile(file),
    );
  }
  @Post('remove') remove(
    @Req() req: ActorRequest,
    @Param('id') id: string,
    @Body() body: FileMutationDto,
  ) {
    return this.files.change(
      req.user.id,
      id,
      body.path,
      body.expectedUpdatedAt,
      null,
    );
  }
}

@Controller('admin/services/:id/project-files')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminServiceProjectFilesController {
  constructor(private readonly files: ServiceProjectFilesService) {}
  @Get() @Permissions('service:read:any') get(
    @Req() req: ActorRequest,
    @Param('id') id: string,
  ) {
    return this.files.get(req.user.id, id, true);
  }
  @Post('upload')
  @Permissions('service:manage:any')
  @UseInterceptors(fileUpload())
  upload(
    @Req() req: ActorRequest,
    @Param('id') id: string,
    @Body() body: FileMutationDto,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    return this.files.change(
      req.user.id,
      id,
      body.path,
      body.expectedUpdatedAt,
      requireFile(file),
      true,
    );
  }
  @Post('remove') @Permissions('service:manage:any') remove(
    @Req() req: ActorRequest,
    @Param('id') id: string,
    @Body() body: FileMutationDto,
  ) {
    return this.files.change(
      req.user.id,
      id,
      body.path,
      body.expectedUpdatedAt,
      null,
      true,
    );
  }
}
