import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { ServiceAccessService } from '@/modules/services/access/service-access.service';
import { ServiceWorkspaceBroker } from '@/modules/services/workspace/service-workspace.broker';
import { ServiceJobsService } from '@/modules/jobs/service-jobs.service';
import { publicServiceJob } from '@/modules/jobs/job-public-projection';
import type { ApiPrincipal } from '../credentials/account-credential.store';
import { record } from '../credentials/credential-input';
const select = {
  id: true,
  name: true,
  category: true,
  installStatus: true,
} as const;
export function requireClientScope(
  key: ApiPrincipal,
  scope: string,
  serviceId?: string,
) {
  if (
    !key.scopes.includes(scope as never) ||
    (serviceId !== undefined && !key.serviceIds.includes(serviceId))
  )
    throw new ForbiddenException('ACCOUNT_API_SCOPE_REQUIRED');
}
@Injectable()
export class ClientApiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ServiceAccessService,
    private readonly workspace: ServiceWorkspaceBroker,
    private readonly jobs: ServiceJobsService,
  ) {}
  async list(key: ApiPrincipal) {
    requireClientScope(key, 'services:read');
    const rows = await this.prisma.service.findMany({
      where: { id: { in: key.serviceIds } },
      select,
      orderBy: { name: 'asc' },
    });
    const items = await Promise.all(
      rows.map(async (row) => {
        try {
          await this.access.require(key.userId, row.id, 'service:view');
          return row;
        } catch (error) {
          if (
            error instanceof ForbiddenException ||
            error instanceof NotFoundException
          )
            return null;
          throw error;
        }
      }),
    );
    return { items: items.filter((item) => item !== null) };
  }
  async detail(key: ApiPrincipal, serviceId: string) {
    requireClientScope(key, 'services:read', serviceId);
    await this.access.require(key.userId, serviceId, 'service:view');
    return this.prisma.service.findUniqueOrThrow({
      where: { id: serviceId },
      select,
    });
  }
  async resources(key: ApiPrincipal, serviceId: string) {
    requireClientScope(key, 'resources:read', serviceId);
    await this.access.require(key.userId, serviceId, [
      'service:view',
      'service:resources:view',
    ]);
    return this.workspace.metrics(key.userId, serviceId);
  }
  async power(key: ApiPrincipal, serviceId: string, input: unknown) {
    const value = record(input, ['action']);
    if (!['start', 'stop', 'restart'].includes(value.action as string))
      throw new BadRequestException('ACCOUNT_API_ACTION_INVALID');
    const action = value.action as 'start' | 'stop' | 'restart';
    requireClientScope(key, `power:${action}`, serviceId);
    await this.access.require(key.userId, serviceId, [
      'service:view',
      `service:power:${action}`,
    ]);
    return publicServiceJob(
      await this.jobs.createOwnerLifecycle(
        key.userId,
        serviceId,
        action.toUpperCase() as 'START' | 'STOP' | 'RESTART',
      ),
    );
  }
}
