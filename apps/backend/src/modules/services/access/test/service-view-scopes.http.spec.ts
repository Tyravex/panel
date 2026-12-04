import type { Server } from 'node:http';
import {
  ExecutionContext,
  type INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { MINECRAFT_NETWORK } from '@shared/types';
import { PrismaService } from '@/prisma/prisma.service';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { ServicesController } from '../../services.controller';
import { ServicesService } from '../../services.service';
import { ServiceMembersService } from '../../members/service-members.service';
import { ServiceInvitationsController } from '../../members/service-invitations.controller';
import { ServiceOwnerConfigurationController } from '../../configuration/service-owner-configuration.controller';
import { ServiceOwnerConfigurationService } from '../../configuration/service-owner-configuration.service';
import { ServiceOwnerInstallationController } from '../../configuration/service-owner-installation.controller';
import { ServiceCompatibilityService } from '../../configuration/service-compatibility.service';
import { ServiceBotIdentityController } from '../../identity/service-bot-identity.controller';
import { ServiceBotIdentityService } from '../../identity/service-bot-identity.service';
import { ServicePresentationController } from '../../presentation/service-presentation.controller';
import { ServicePresentationService } from '../../presentation/service-presentation.service';
import { ArtworkController } from '@/modules/artwork/artwork.controller';
import { ArtworkService } from '@/modules/artwork/artwork.service';
import { ServiceNetworkController } from '@/modules/node-network/node-network.controller';
import { NodeNetworkService } from '@/modules/node-network/node-network.service';
import { ServiceNetworkConfigurationService } from '@/modules/node-network/service-network-configuration.service';
import { ServiceDomainsController } from '@/modules/domains/domains.controller';
import { ServiceDomainsService } from '@/modules/domains/service-domains.service';
import { DomainAccessService } from '@/modules/domains/domain-access.service';
import {
  DomainAdminService,
  defaultDomainSettings,
} from '@/modules/domains/domain-admin.service';
import { DomainReconcilerService } from '@/modules/domains/domain-reconciler.service';

describe('Granular service views through real HTTP services', () => {
  let app: INestApplication<Server>;
  let grants: string[];
  const revision = '2026-12-03T10:00:00.000Z';
  const row = {
    id: 'service',
    userId: 1,
    name: 'Service',
    description: 'Private description',
    updatedAt: new Date(revision),
    createdAt: new Date(revision),
    installStatus: 'DRAFT',
    category: { key: 'discord_bot', name: 'Discord' },
    categoryId: 'bots',
    nodeId: 'node',
    node: {
      id: 'node',
      name: 'Private node',
      domainEndpoint: {
        hostname: 'node.example.com',
        ipv4: '1.1.1.1',
        ipv6: null,
      },
    },
    memoryMb: 512,
    cpuPercent: 100,
    diskMb: 1024,
    dockerImage: 'private/image:tag',
    jobs: [],
    artworkChoiceId: null,
    egg: {
      id: 'egg',
      key: 'minecraft',
      name: 'Minecraft',
      version: '1.2.0',
      repositoryId: 'official',
      repository: { id: 'official', name: 'Official', status: 'ENABLED' },
      manifest: { network: MINECRAFT_NETWORK },
    },
    eggConfiguration: {
      projectRepositoryUrl: 'https://github.com/example/private-config',
      environmentEncrypted: 'ciphertext',
      profileId: null,
    },
    portAllocation: {
      nodeId: 'node',
      hostPort: 25565,
      protocol: 'tcp',
      addressId: 'assigned',
      address: { host: '1.1.1.1' },
    },
    portReservations: [],
    domainPolicy: null,
    presentation: {
      links: [{ kind: 'panel', url: 'https://panel.example.com/' }],
    },
  };
  const db = {
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
    user: { findFirst: jest.fn() },
    service: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    serviceMember: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    artworkChoice: { findMany: jest.fn() },
    nodeAddress: { findMany: jest.fn() },
    domainSettings: { upsert: jest.fn() },
    domainZone: { findMany: jest.fn() },
    serviceDomain: { findMany: jest.fn(), create: jest.fn() },
    egg: { findMany: jest.fn() },
  };
  const prisma = db as unknown as PrismaService;
  const admin = { settings: jest.fn() };
  const compatibility = { get: jest.fn() };
  const identity = new ServiceBotIdentityService(prisma);
  beforeAll(async () => {
    const members = new ServiceMembersService(prisma);
    const module = await Test.createTestingModule({
      controllers: [
        ServicesController,
        ServiceInvitationsController,
        ServiceOwnerConfigurationController,
        ServiceOwnerInstallationController,
        ServiceBotIdentityController,
        ServicePresentationController,
        ArtworkController,
        ServiceNetworkController,
        ServiceDomainsController,
      ],
      providers: [
        {
          provide: ServicesService,
          useValue: new ServicesService(prisma, members),
        },
        { provide: ServiceMembersService, useValue: members },
        {
          provide: ServiceOwnerConfigurationService,
          useValue: new ServiceOwnerConfigurationService(prisma, {} as never),
        },
        { provide: ServiceCompatibilityService, useValue: compatibility },
        { provide: ServiceBotIdentityService, useValue: identity },
        {
          provide: ServicePresentationService,
          useValue: new ServicePresentationService(prisma),
        },
        {
          provide: ArtworkService,
          useValue: new ArtworkService(prisma, {} as never),
        },
        {
          provide: NodeNetworkService,
          useValue: new NodeNetworkService(prisma),
        },
        {
          provide: ServiceNetworkConfigurationService,
          useValue: new ServiceNetworkConfigurationService(
            prisma,
            {} as never,
            {} as never,
          ),
        },
        {
          provide: ServiceDomainsService,
          useValue: new ServiceDomainsService(
            prisma,
            new DomainAccessService(prisma),
            admin as unknown as DomainAdminService,
          ),
        },
        {
          provide: DomainReconcilerService,
          useValue: new DomainReconcilerService(
            prisma,
            {} as never,
            {} as never,
            new DomainAccessService(prisma),
            admin as unknown as DomainAdminService,
          ),
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context
            .switchToHttp()
            .getRequest<{ headers: Record<string, string>; user?: unknown }>();
          if (!req.headers['x-actor']) throw new UnauthorizedException();
          req.user = { id: Number(req.headers['x-actor']), permissions: [] };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.resetAllMocks();
    grants = ['service:view'];
    db.$queryRaw.mockResolvedValue([{ id: 'service', ready: true }]);
    db.$transaction.mockImplementation((work: (tx: typeof db) => unknown) =>
      work(db),
    );
    db.service.findUnique.mockResolvedValue(row);
    db.service.findFirst.mockResolvedValue(row);
    db.service.findMany.mockResolvedValue([]);
    db.user.findFirst.mockResolvedValue({ id: 2 });
    db.serviceMember.findUnique.mockImplementation(() =>
      Promise.resolve({ permissions: [...grants], user: { isActive: true } }),
    );
    db.serviceMember.findMany.mockResolvedValue([
      {
        userId: 3,
        permissions: ['service:view'],
        user: { id: 3, username: 'Member' },
      },
    ]);
    db.artworkChoice.findMany.mockResolvedValue([]);
    db.nodeAddress.findMany.mockResolvedValue([
      { id: 'assigned', host: '1.1.1.1' },
    ]);
    db.domainZone.findMany.mockResolvedValue([]);
    db.serviceDomain.findMany.mockResolvedValue([
      {
        id: 'domain',
        hostname: 'game.example.com',
        kind: 'CUSTOM',
        challenge: 'public-dns-challenge',
        status: 'ACTIVE',
        isPrimary: true,
      },
    ]);
    db.egg.findMany.mockResolvedValue([
      { id: 'egg', manifest: row.egg.manifest },
    ]);
    admin.settings.mockResolvedValue(defaultDomainSettings);
    compatibility.get.mockResolvedValue({
      ready: false,
      startReady: false,
      canKill: true,
      blockers: ['REQUIRED_VARIABLES_MISSING', 'NETWORK_ADDRESS_REQUIRED'],
      startBlockers: [
        'PROJECT_FILES_REQUIRED',
        'raw=private-token 1.1.1.1:25565',
      ],
      missingVariables: ['TOKEN'],
      catalog: row.egg.manifest,
      requiredCapabilities: ['private-agent-detail'],
    });
  });
  const views = [
    ['configuration', 'service:settings:view'],
    ['configuration/software', 'service:software:view'],
    ['artwork', 'service:appearance:view'],
    ['bot-identity', 'service:appearance:view'],
    ['presentation', 'service:settings:view'],
    ['network', 'service:network:view'],
    ['domains', 'service:domains:view'],
    ['members', 'service:members:view'],
    ['invitations', 'service:members:view'],
  ];
  it.each(views)(
    'rejects basic-only access to %s before returning its domain data',
    async (path) => {
      await request(app.getHttpServer())
        .get(`/services/service/${path}`)
        .set('x-actor', '2')
        .expect(403);
      expect(db.service.findFirst).not.toHaveBeenCalled();
    },
  );
  it.each(views)(
    'allows read-only access to %s using its own view grant',
    async (path, permission) => {
      grants.push(permission);
      await request(app.getHttpServer())
        .get(`/services/service/${path}`)
        .set('x-actor', '2')
        .expect(200);
    },
  );
  it('does not disclose software, node, resources or environment through general settings', async () => {
    grants.push('service:settings:view');
    const response = await request(app.getHttpServer())
      .get('/services/service/configuration')
      .set('x-actor', '2')
      .expect(200);
    for (const hidden of [
      'private/image',
      'Private node',
      'ciphertext',
      'projectRepositoryUrl',
      '1.1.1.1',
      'memoryMb',
      'version',
    ])
      expect(response.text).not.toContain(hidden);
    expect(response.text).toContain('Private description');
  });
  it('lets domain readers see names without exposing underlying IPs, ports or DNS targets', async () => {
    grants.push('service:domains:view');
    const response = await request(app.getHttpServer())
      .get('/services/service/domains')
      .set('x-actor', '2')
      .expect(200);
    expect(response.text).toContain('game.example.com');
    expect(response.text).not.toMatch(
      /1\.1\.1\.1|25565|node\.example\.com|SRV/,
    );
    grants.push('service:network:view');
    const network = await request(app.getHttpServer())
      .get('/services/service/domains')
      .set('x-actor', '2')
      .expect(200);
    expect(network.text).toContain('25565');
  });
  it('never allows address or port changes through the user endpoint, including for the owner', async () => {
    grants.push('service:network:view');
    for (const actor of ['1', '2'])
      await request(app.getHttpServer())
        .patch('/services/service/network')
        .set('x-actor', actor)
        .send({ enabled: true, hostPort: 25566 })
        .expect(403);
    expect(db.service.update).not.toHaveBeenCalled();
  });
  it.each([
    ['configuration', { expectedUpdatedAt: revision }, 'service:software:view'],
    ['artwork', { choiceId: null }, 'service:appearance:view'],
    [
      'presentation',
      { expectedUpdatedAt: revision, links: [] },
      'service:settings:view',
    ],
    ['members/3', { permissions: ['service:view'] }, 'service:members:view'],
  ])(
    'does not turn a view grant into mutation access at %s',
    async (path, body, permission) => {
      grants.push(permission);
      await request(app.getHttpServer())
        .patch(`/services/service/${path}`)
        .set('x-actor', '2')
        .send(body)
        .expect(403);
      expect(db.service.updateMany).not.toHaveBeenCalled();
      expect(db.serviceMember.update).not.toHaveBeenCalled();
    },
  );
  it('protects the Egg catalog with the selected service software view', async () => {
    await request(app.getHttpServer())
      .get('/services/available-eggs')
      .set('x-actor', '2')
      .expect(403);
    await request(app.getHttpServer())
      .get('/services/available-eggs?serviceId=service')
      .set('x-actor', '2')
      .expect(403);
    expect(db.egg.findMany).not.toHaveBeenCalled();
    grants.push('service:software:view');
    await request(app.getHttpServer())
      .get('/services/available-eggs?serviceId=service')
      .set('x-actor', '2')
      .expect(200);
  });
  it('does not execute readiness reads for a basic-only member', async () => {
    await request(app.getHttpServer())
      .get('/services/service/installation-readiness')
      .set('x-actor', '2')
      .expect(403);
    expect(compatibility.get).not.toHaveBeenCalled();
  });
  it('does not permit domain or invitation mutations with only read access', async () => {
    grants.push('service:domains:view', 'service:members:view');
    await request(app.getHttpServer())
      .post('/services/service/domains')
      .set('x-actor', '2')
      .send({ kind: 'CUSTOM', hostname: 'game.example.com' })
      .expect(403);
    await request(app.getHttpServer())
      .post('/services/service/domains/domain/check')
      .set('x-actor', '2')
      .expect(403);
    await request(app.getHttpServer())
      .post('/services/service/invitations')
      .set('x-actor', '2')
      .send({ username: 'target', permissions: ['service:view'] })
      .expect(403);
    expect(db.serviceDomain.create).not.toHaveBeenCalled();
    expect(db.$executeRaw).not.toHaveBeenCalled();
  });
  it('never sends an Egg identifier as invitation preview metadata', async () => {
    await request(app.getHttpServer())
      .get('/services/invitations/pending')
      .set('x-actor', '2')
      .expect(200);
    const [segments] = db.$queryRaw.mock.calls[1] as [TemplateStringsArray];
    expect(segments.join('')).not.toContain('AS "serviceEggKey"');
    expect(segments.join('')).toContain('AS "serviceCategoryKey"');
  });
  it('returns only operation readiness and permitted known diagnostics to a power operator', async () => {
    grants.push('service:power:start');
    const response = await request(app.getHttpServer())
      .get('/services/service/installation-readiness')
      .set('x-actor', '2')
      .expect(200);
    expect(response.text).toContain('SERVICE_READINESS_DETAILS_RESTRICTED');
    expect(response.text).not.toMatch(
      /TOKEN|PROJECT_FILES_REQUIRED|NETWORK_ADDRESS_REQUIRED|1\.1\.1\.1|25565|private-agent-detail|catalog/,
    );
    grants.push(
      'service:software:view',
      'service:network:view',
      'service:environment:view',
    );
    const detailed = await request(app.getHttpServer())
      .get('/services/service/installation-readiness')
      .set('x-actor', '2')
      .expect(200);
    expect(detailed.text).toContain('TOKEN');
    expect(detailed.text).toContain('PROJECT_FILES_REQUIRED');
    expect(detailed.text).not.toMatch(
      /private-token|25565|private-agent-detail|catalog/,
    );
  });
});
