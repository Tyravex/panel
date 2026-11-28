-- No existing pools or service assignments are changed.
CREATE TABLE "NodePortExclusion" (
  "id" TEXT NOT NULL,
  "poolId" TEXT NOT NULL,
  "hostPort" INTEGER NOT NULL,
  "state" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NodePortExclusion_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "NodePortExclusion_poolId_fkey" FOREIGN KEY ("poolId") REFERENCES "NodePortPool"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "NodePortExclusion_port_check" CHECK ("hostPort" BETWEEN 1024 AND 65535),
  CONSTRAINT "NodePortExclusion_state_check" CHECK ("state" IN ('DISABLED', 'REMOVED'))
);
CREATE UNIQUE INDEX "NodePortExclusion_poolId_hostPort_key" ON "NodePortExclusion"("poolId", "hostPort");
