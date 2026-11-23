import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import cookieParser from 'cookie-parser';
import type { Server } from 'node:http';
import { PrismaModule } from '@/prisma/prisma.module';
import { PrismaService } from '@/prisma/prisma.service';
import { AuthController } from '@/modules/auth/auth.controller';
import { AuthService } from '@/modules/auth/auth.service';
import { JwtStrategy } from '@/modules/auth/strategies/jwt.strategy';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { RegistrationRateLimitGuard } from '@/modules/auth/guards/registration-rate-limit.guard';
import { RegistrationRateLimitStore } from '@/modules/auth/registration-rate-limit.store';
import { RegistrationSettingsService } from '@/modules/auth/registration-settings.service';
import { NotificationsController } from '@/modules/notifications/notifications.controller';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { NotificationsGateway } from '@/modules/notifications/notifications.gateway';
import { ServicesController } from '@/modules/services/services.controller';
import { ServicesService } from '@/modules/services/services.service';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { HttpPerformanceMiddleware } from '@/infrastructure/observability/http-performance.middleware';
import { PerformanceController } from '@/infrastructure/observability/performance.controller';
import { PerformanceMetricsService } from '@/infrastructure/observability/performance-metrics.service';
import { requireIntegrationDatabase } from '../test-database.guard';

/** Production controllers, authentication and SQL; agent and scheduler workers are excluded. */
export async function createPerformanceHarness(): Promise<
  INestApplication<Server>
> {
  if (
    process.env.TYRAVEX_PERFORMANCE_TEST_ACTIVE !== '1' ||
    requireIntegrationDatabase() !== process.env.DATABASE_URL
  )
    throw new Error('Use the disposable performance runner.');
  const module = await Test.createTestingModule({
    imports: [
      PrismaModule,
      PassportModule.register({ session: false }),
      JwtModule.register({ secret: process.env.JWT_SECRET }),
    ],
    controllers: [
      AuthController,
      ServicesController,
      NotificationsController,
      PerformanceController,
    ],
    providers: [
      AuthService,
      JwtStrategy,
      JwtAuthGuard,
      PermissionsGuard,
      RegistrationSettingsService,
      RegistrationRateLimitGuard,
      RegistrationRateLimitStore,
      NotificationsGateway,
      NotificationsService,
      ServicesService,
      PerformanceMetricsService,
      HttpPerformanceMiddleware,
      { provide: ConfigService, useValue: new ConfigService({}) },
    ],
  }).compile();
  const app = module.createNestApplication<INestApplication<Server>>({
    logger: ['error', 'warn'],
  });
  const middleware = module.get(HttpPerformanceMiddleware);
  app.use(middleware.use.bind(middleware));
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  try {
    await app.listen(0, '127.0.0.1');
    // Verify provider initialization before returning a listening test application.
    app.get(PrismaService).getPerformanceSnapshot();
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
}
