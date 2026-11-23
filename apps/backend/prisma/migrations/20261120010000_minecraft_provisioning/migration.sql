CREATE TABLE "ServiceMinecraftConfiguration" (
    "serviceId" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "artifactUrl" TEXT NOT NULL,
    "artifactSha1" TEXT NOT NULL,
    "artifactBytes" INTEGER NOT NULL,
    "javaMajor" INTEGER NOT NULL,
    "eulaAcceptedAt" TIMESTAMP(3) NOT NULL,
    "eulaAcceptedById" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ServiceMinecraftConfiguration_pkey" PRIMARY KEY ("serviceId"),
    CONSTRAINT "ServiceMinecraftConfiguration_artifact_check" CHECK ("artifactBytes" > 0 AND "artifactBytes" <= 536870912 AND "artifactSha1" ~ '^[a-f0-9]{40}$'),
    CONSTRAINT "ServiceMinecraftConfiguration_java_check" CHECK ("javaMajor" IN (8,16,17,21,25))
);

CREATE TABLE "ServicePortAllocation" (
    "serviceId" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "hostPort" INTEGER NOT NULL,
    "protocol" TEXT NOT NULL DEFAULT 'tcp',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ServicePortAllocation_pkey" PRIMARY KEY ("serviceId"),
    CONSTRAINT "ServicePortAllocation_port_check" CHECK ("hostPort" BETWEEN 1024 AND 65535 AND "protocol" = 'tcp')
);

CREATE UNIQUE INDEX "ServicePortAllocation_nodeId_hostPort_protocol_key" ON "ServicePortAllocation"("nodeId", "hostPort", "protocol");
ALTER TABLE "ServiceMinecraftConfiguration" ADD CONSTRAINT "ServiceMinecraftConfiguration_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ServicePortAllocation" ADD CONSTRAINT "ServicePortAllocation_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ServicePortAllocation" ADD CONSTRAINT "ServicePortAllocation_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "Node"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
