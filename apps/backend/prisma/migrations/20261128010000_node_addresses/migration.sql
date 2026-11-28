-- Preserve legacy wildcard publications while introducing address-scoped pools.
CREATE TABLE "NodeAddress" (
  "id" TEXT NOT NULL,
  "nodeId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "host" TEXT NOT NULL,
  "alias" TEXT,
  "bindIp" TEXT NOT NULL DEFAULT '0.0.0.0',
  "ipv4" TEXT,
  "ipv6" TEXT,
  "isEnabled" BOOLEAN NOT NULL DEFAULT true,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NodeAddress_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "NodeAddress_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "Node"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "NodeAddress_default_enabled_check" CHECK (NOT "isDefault" OR "isEnabled")
);
CREATE UNIQUE INDEX "NodeAddress_id_nodeId_bindIp_key" ON "NodeAddress"("id", "nodeId", "bindIp");
CREATE UNIQUE INDEX "NodeAddress_nodeId_host_key" ON "NodeAddress"("nodeId", "host");
CREATE UNIQUE INDEX "NodeAddress_one_default_per_node" ON "NodeAddress"("nodeId") WHERE "isDefault";
CREATE INDEX "NodeAddress_nodeId_isEnabled_idx" ON "NodeAddress"("nodeId", "isEnabled");

INSERT INTO "NodeAddress" ("id", "nodeId", "name", "host", "ipv4", "ipv6", "isDefault", "updatedAt")
SELECT 'legacy-address:' || n."id", n."id", 'Default', COALESCE(NULLIF(n."connectionHost", ''), e."hostname"), e."ipv4", e."ipv6", true, CURRENT_TIMESTAMP
FROM "Node" n LEFT JOIN "NodeDomainEndpoint" e ON e."nodeId" = n."id"
WHERE COALESCE(NULLIF(n."connectionHost", ''), e."hostname") IS NOT NULL;

ALTER TABLE "NodePortPool" ADD COLUMN "addressId" TEXT, ADD COLUMN "bindIp" TEXT NOT NULL DEFAULT '0.0.0.0';
ALTER TABLE "ServicePortAllocation" ADD COLUMN "addressId" TEXT, ADD COLUMN "bindIp" TEXT NOT NULL DEFAULT '0.0.0.0';
ALTER TABLE "NodePortReservation" ADD COLUMN "addressId" TEXT, ADD COLUMN "bindIp" TEXT NOT NULL DEFAULT '0.0.0.0';

UPDATE "NodePortPool" p SET "addressId" = a."id" FROM "NodeAddress" a WHERE a."nodeId" = p."nodeId" AND a."isDefault";
UPDATE "ServicePortAllocation" p SET "addressId" = a."id" FROM "NodeAddress" a WHERE a."nodeId" = p."nodeId" AND a."isDefault";
UPDATE "NodePortReservation" p SET "addressId" = a."id" FROM "NodeAddress" a WHERE a."nodeId" = p."nodeId" AND a."isDefault";

DROP INDEX "ServicePortAllocation_nodeId_hostPort_protocol_key";
DROP INDEX "NodePortReservation_nodeId_hostPort_protocol_key";
CREATE UNIQUE INDEX "ServicePortAllocation_nodeId_bindIp_hostPort_protocol_key" ON "ServicePortAllocation"("nodeId", "bindIp", "hostPort", "protocol");
CREATE UNIQUE INDEX "NodePortReservation_nodeId_bindIp_hostPort_protocol_key" ON "NodePortReservation"("nodeId", "bindIp", "hostPort", "protocol");
CREATE INDEX "NodePortPool_addressId_idx" ON "NodePortPool"("addressId");
CREATE INDEX "ServicePortAllocation_addressId_idx" ON "ServicePortAllocation"("addressId");
CREATE INDEX "NodePortReservation_addressId_idx" ON "NodePortReservation"("addressId");

ALTER TABLE "NodePortPool" ADD CONSTRAINT "NodePortPool_addressId_nodeId_bindIp_fkey" FOREIGN KEY ("addressId", "nodeId", "bindIp") REFERENCES "NodeAddress"("id", "nodeId", "bindIp") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "ServicePortAllocation" ADD CONSTRAINT "ServicePortAllocation_addressId_nodeId_bindIp_fkey" FOREIGN KEY ("addressId", "nodeId", "bindIp") REFERENCES "NodeAddress"("id", "nodeId", "bindIp") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "NodePortReservation" ADD CONSTRAINT "NodePortReservation_addressId_nodeId_bindIp_fkey" FOREIGN KEY ("addressId", "nodeId", "bindIp") REFERENCES "NodeAddress"("id", "nodeId", "bindIp") ON DELETE RESTRICT ON UPDATE RESTRICT;
