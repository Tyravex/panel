import { Injectable, Logger, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { positiveInteger } from '@/prisma/database-pool.config';
import { PerformanceMetricsService } from './performance-metrics.service';
import type { HttpRequestContext } from './http-request-context';

@Injectable()
export class HttpPerformanceMiddleware implements NestMiddleware {
  private readonly logger = new Logger(HttpPerformanceMiddleware.name);
  private readonly slowMs = positiveInteger(
    process.env,
    'PERFORMANCE_SLOW_HTTP_MS',
    1000,
    1,
    600000,
  );

  constructor(private readonly metrics: PerformanceMetricsService) {}

  use(request: Request, response: Response, next: NextFunction): void {
    const requestId = randomUUID();
    (request as Request & HttpRequestContext).performanceRequestId = requestId;
    const started = performance.now();
    response.setHeader('X-Request-Id', requestId);
    this.metrics.begin();
    let finished = false;
    const record = () => {
      if (finished) return;
      finished = true;
      response.removeListener('finish', record);
      response.removeListener('close', record);
      const aborted = !response.writableFinished;
      const status = aborted ? 499 : response.statusCode;
      const durationMs = performance.now() - started;
      const matchedRoute: unknown = request.route;
      const path =
        matchedRoute !== null &&
        typeof matchedRoute === 'object' &&
        'path' in matchedRoute
          ? matchedRoute.path
          : undefined;
      const method = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(
        request.method,
      )
        ? request.method
        : 'OTHER';
      const route = `${method} ${typeof path === 'string' ? path : 'UNMATCHED'}`;
      this.metrics.finish(route, durationMs, status, aborted);
      if (durationMs >= this.slowMs)
        this.logger.warn(
          JSON.stringify({
            event: 'slow_http_request',
            requestId,
            route,
            status,
            durationMs: Math.round(durationMs),
            ...((request as Request & HttpRequestContext).workspaceTiming
              ? {
                  workspace: (request as Request & HttpRequestContext)
                    .workspaceTiming,
                }
              : {}),
          }),
        );
    };
    response.once('finish', record);
    response.once('close', record);
    next();
  }
}
