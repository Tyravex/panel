BEGIN;
ALTER TABLE "Node" ADD COLUMN "connectionHost" TEXT;
CREATE TABLE "NodePortPool" (
  "id" TEXT NOT NULL,
  "nodeId" TEXT NOT NULL,
  "startPort" INTEGER NOT NULL,
  "endPort" INTEGER NOT NULL,
  "protocol" TEXT NOT NULL,
  "label" TEXT NOT NULL DEFAULT '',
  "isEnabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NodePortPool_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "NodePortPool_range_check" CHECK ("startPort" >= 1024 AND "endPort" <= 65535 AND "endPort" >= "startPort" AND "endPort" - "startPort" < 1000),
  CONSTRAINT "NodePortPool_protocol_check" CHECK ("protocol" IN ('tcp', 'udp')),
  CONSTRAINT "NodePortPool_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "Node"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "NodePortPool_nodeId_protocol_idx" ON "NodePortPool"("nodeId", "protocol");
CREATE TABLE "NodePortReservation" (
  "id" TEXT NOT NULL,
  "nodeId" TEXT NOT NULL,
  "serviceId" TEXT NOT NULL,
  "hostPort" INTEGER NOT NULL,
  "protocol" TEXT NOT NULL,
  "label" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NodePortReservation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "NodePortReservation_port_check" CHECK ("hostPort" BETWEEN 1024 AND 65535 AND "protocol" IN ('tcp', 'udp')),
  CONSTRAINT "NodePortReservation_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "Node"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "NodePortReservation_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "NodePortReservation_nodeId_hostPort_protocol_key" ON "NodePortReservation"("nodeId", "hostPort", "protocol");
CREATE INDEX "NodePortReservation_serviceId_idx" ON "NodePortReservation"("serviceId");
COMMIT;
