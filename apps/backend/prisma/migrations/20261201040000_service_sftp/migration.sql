CREATE TABLE "ServiceSftpCredential" (
 "id" TEXT PRIMARY KEY,
 "serviceId" TEXT NOT NULL REFERENCES "Service"("id") ON DELETE CASCADE,
 "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
 "label" TEXT NOT NULL,
 "secretHash" TEXT NOT NULL,
 "writable" BOOLEAN NOT NULL DEFAULT false,
 "secrets" BOOLEAN NOT NULL DEFAULT false,
 "expiresAt" TIMESTAMP(3) NOT NULL,
 "revokedAt" TIMESTAMP(3),
 "lastUsedAt" TIMESTAMP(3),
 "leaseId" TEXT,
 "leaseUntil" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ServiceSftpCredential_serviceId_expiresAt_idx" ON "ServiceSftpCredential"("serviceId", "expiresAt");
CREATE INDEX "ServiceSftpCredential_userId_expiresAt_idx" ON "ServiceSftpCredential"("userId", "expiresAt");
