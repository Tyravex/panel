BEGIN;

CREATE TABLE "DomainSettings" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "allowCustom" BOOLEAN NOT NULL DEFAULT true,
  "managedLimit" INTEGER NOT NULL DEFAULT 1,
  "customLimit" INTEGER NOT NULL DEFAULT 2,
  "cooldownDays" INTEGER NOT NULL DEFAULT 7,
  "reservedPrefixes" TEXT[] DEFAULT ARRAY['www', 'mail', 'admin', 'api', 'panel', 'ns1', 'ns2']::TEXT[],
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DomainSettings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DomainSettings_limits_check" CHECK ("id" = 1 AND "managedLimit" BETWEEN 0 AND 20 AND "customLimit" BETWEEN 0 AND 20 AND "cooldownDays" BETWEEN 1 AND 365)
);
CREATE TABLE "DomainZone" (
  "id" TEXT NOT NULL,
  "hostname" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'MANUAL',
  "providerZoneId" TEXT,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "userSelectable" BOOLEAN NOT NULL DEFAULT true,
  "automatic" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DomainZone_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DomainZone_provider_check" CHECK ("provider" IN ('MANUAL', 'CLOUDFLARE'))
);
CREATE UNIQUE INDEX "DomainZone_hostname_key" ON "DomainZone"("hostname");
CREATE TABLE "NodeDomainEndpoint" (
  "nodeId" TEXT NOT NULL,
  "hostname" TEXT NOT NULL,
  "ipv4" TEXT,
  "ipv6" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NodeDomainEndpoint_pkey" PRIMARY KEY ("nodeId"),
  CONSTRAINT "NodeDomainEndpoint_address_check" CHECK ("ipv4" IS NOT NULL OR "ipv6" IS NOT NULL),
  CONSTRAINT "NodeDomainEndpoint_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "Node"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "NodeDomainEndpoint_hostname_key" ON "NodeDomainEndpoint"("hostname");
CREATE TABLE "ServiceDomainPolicy" (
  "serviceId" TEXT NOT NULL,
  "managedLimit" INTEGER NOT NULL,
  "customLimit" INTEGER NOT NULL,
  "allowCustom" BOOLEAN NOT NULL,
  "allowedZoneIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ServiceDomainPolicy_pkey" PRIMARY KEY ("serviceId"),
  CONSTRAINT "ServiceDomainPolicy_limits_check" CHECK ("managedLimit" BETWEEN 0 AND 20 AND "customLimit" BETWEEN 0 AND 20),
  CONSTRAINT "ServiceDomainPolicy_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "ServiceDomain" (
  "id" TEXT NOT NULL,
  "serviceId" TEXT NOT NULL,
  "zoneId" TEXT,
  "hostname" TEXT NOT NULL,
  "alias" TEXT NOT NULL DEFAULT '',
  "kind" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "challenge" TEXT NOT NULL,
  "verifiedAt" TIMESTAMP(3),
  "checkedAt" TIMESTAMP(3),
  "errorCode" TEXT,
  "providerRecords" JSONB,
  "leaseUntil" TIMESTAMP(3),
  "releasedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ServiceDomain_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ServiceDomain_kind_check" CHECK (("kind" = 'CUSTOM' AND "zoneId" IS NULL) OR ("kind" = 'MANAGED' AND "zoneId" IS NOT NULL)),
  CONSTRAINT "ServiceDomain_status_check" CHECK ("status" IN ('PENDING', 'VERIFYING', 'ACTIVE', 'ERROR', 'REMOVING', 'RELEASED')),
  CONSTRAINT "ServiceDomain_alias_check" CHECK (length("alias") <= 80),
  CONSTRAINT "ServiceDomain_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ServiceDomain_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "DomainZone"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ServiceDomain_hostname_key" ON "ServiceDomain"("hostname");
CREATE INDEX "ServiceDomain_serviceId_status_idx" ON "ServiceDomain"("serviceId", "status");
CREATE INDEX "ServiceDomain_status_leaseUntil_idx" ON "ServiceDomain"("status", "leaseUntil");

-- Serialize primary address changes in the application and enforce the invariant here.
CREATE UNIQUE INDEX "ServiceDomain_primary_service_key" ON "ServiceDomain"("serviceId") WHERE "isPrimary" = true;

COMMIT;
