CREATE TABLE "ServiceGameAuthorization" (
  "serviceId" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "ownerUserId" INTEGER NOT NULL,
  "credentialsEncrypted" TEXT,
  "flowEncrypted" TEXT,
  "flowExpiresAt" TIMESTAMP(3),
  "pollAfter" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ServiceGameAuthorization_pkey" PRIMARY KEY ("serviceId", "purpose"),
  CONSTRAINT "ServiceGameAuthorization_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ServiceGameAuthorization_purpose_check" CHECK ("purpose" IN ('download', 'server'))
);
