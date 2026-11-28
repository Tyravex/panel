import { Module } from '@nestjs/common';
import { DomainAssignmentsService } from './administration/domain-assignments.service';
import { DomainAccessService } from './domain-access.service';
import { DomainAdminService } from './domain-admin.service';
import { DomainReconcilerService } from './domain-reconciler.service';
import { DomainWorker } from './domain-worker';
import { ServiceDomainsService } from './service-domains.service';
import { DomainResolver } from './dns/domain-resolver';
import { CloudflareDnsProvider } from './dns/cloudflare-dns.provider';
import {
  AdminServiceDomainsController,
  DomainAdministrationController,
  ServiceDomainsController,
} from './domains.controller';

@Module({
  controllers: [
    ServiceDomainsController,
    AdminServiceDomainsController,
    DomainAdministrationController,
  ],
  providers: [
    DomainAssignmentsService,
    DomainAccessService,
    DomainAdminService,
    DomainReconcilerService,
    DomainWorker,
    ServiceDomainsService,
    DomainResolver,
    CloudflareDnsProvider,
  ],
  exports: [ServiceDomainsService, DomainAdminService],
})
export class DomainsModule {}
