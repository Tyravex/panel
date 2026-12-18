import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ThemesService } from './themes.service';
import { CookieMutationOriginGuard } from '@/infrastructure/http/cookie-mutation-origin.guard';

interface ThemeRequest {
  user: { id: number; permissions?: string[] };
}
function permission(req: ThemeRequest, key: string) {
  if (!req.user.permissions?.includes(key)) throw new ForbiddenException();
}

@Controller('themes')
export class ThemesController {
  constructor(private readonly themes: ThemesService) {}
  @Get('default') defaultTheme() {
    return this.themes.defaultTheme();
  }
  @Get('available') @UseGuards(JwtAuthGuard) available(
    @Req() req: ThemeRequest,
  ) {
    return this.themes.available(req.user.id);
  }
  @Patch('selection')
  @UseGuards(JwtAuthGuard, CookieMutationOriginGuard)
  select(@Req() req: ThemeRequest, @Body() body: unknown) {
    return this.themes.select(req.user.id, body);
  }
}

@Controller('admin/themes')
@UseGuards(JwtAuthGuard)
export class AdminThemesController {
  constructor(private readonly themes: ThemesService) {}
  @Get() list(@Req() req: ThemeRequest) {
    permission(req, 'settings:read');
    return this.themes.list();
  }
  @Post() @UseGuards(CookieMutationOriginGuard) create(
    @Req() req: ThemeRequest,
    @Body() body: unknown,
  ) {
    permission(req, 'settings:manage');
    return this.themes.save(null, body, req.user.id);
  }
  @Patch(':id') @UseGuards(CookieMutationOriginGuard) update(
    @Req() req: ThemeRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    permission(req, 'settings:manage');
    return this.themes.save(id, body, req.user.id);
  }
  @Post(':id/default') @UseGuards(CookieMutationOriginGuard) setDefault(
    @Req() req: ThemeRequest,
    @Param('id') id: string,
  ) {
    permission(req, 'settings:manage');
    return this.themes.setDefault(id, req.user.id);
  }
}
