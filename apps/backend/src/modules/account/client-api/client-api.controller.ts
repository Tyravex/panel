import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ClientApiGuard, type ClientRequest } from './client-api.guard';
import { ClientApiService } from './client-api.service';
@Controller('client/v1/services')
@UseGuards(ClientApiGuard)
export class ClientApiController {
  constructor(private readonly service: ClientApiService) {}
  @Get() @Header('Cache-Control', 'no-store') list(@Req() r: ClientRequest) {
    return this.service.list(r.clientKey);
  }
  @Get(':id') @Header('Cache-Control', 'no-store') detail(
    @Req() r: ClientRequest,
    @Param('id') id: string,
  ) {
    return this.service.detail(r.clientKey, id);
  }
  @Get(':id/resources') @Header('Cache-Control', 'no-store') resources(
    @Req() r: ClientRequest,
    @Param('id') id: string,
  ) {
    return this.service.resources(r.clientKey, id);
  }
  @Post(':id/power') @Header('Cache-Control', 'no-store') power(
    @Req() r: ClientRequest,
    @Param('id') id: string,
    @Body() input: unknown,
  ) {
    return this.service.power(r.clientKey, id, input);
  }
}
