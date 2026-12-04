CREATE TABLE "ServiceDatabaseHost" (
 "id" TEXT PRIMARY KEY, "name" TEXT NOT NULL, "engine" TEXT NOT NULL,
 "hostname" TEXT NOT NULL, "port" INTEGER NOT NULL,
 "tls" BOOLEAN NOT NULL DEFAULT true, "enabled" BOOLEAN NOT NULL DEFAULT false,
 "maxDatabases" INTEGER NOT NULL DEFAULT 100, "credentialsEncrypted" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK ("engine" IN ('postgresql','mysql','mariadb','mongodb')),
 CHECK ("port" BETWEEN 1 AND 65535), CHECK ("maxDatabases" BETWEEN 1 AND 100000)
);
CREATE TABLE "ServiceDatabasePolicy" (
 "serviceId" TEXT PRIMARY KEY REFERENCES "Service"("id") ON DELETE CASCADE,
 "databaseLimit" INTEGER NOT NULL DEFAULT 0, "userLimit" INTEGER NOT NULL DEFAULT 0,
 "allowedEngines" TEXT[] NOT NULL DEFAULT '{}', "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK ("databaseLimit" BETWEEN 0 AND 1000), CHECK ("userLimit" BETWEEN 0 AND 10000),
 CHECK ("allowedEngines" <@ ARRAY['postgresql','mysql','mariadb','mongodb']::text[])
);
CREATE TABLE "ServiceDatabase" (
 "id" TEXT PRIMARY KEY,
 "serviceId" TEXT NOT NULL REFERENCES "Service"("id") ON DELETE RESTRICT,
 "hostId" TEXT NOT NULL REFERENCES "ServiceDatabaseHost"("id") ON DELETE RESTRICT,
 "ownerId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
 "name" TEXT NOT NULL, "databaseName" TEXT NOT NULL UNIQUE, "engine" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'PROVISIONING', "errorCode" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK ("engine" IN ('postgresql','mysql','mariadb','mongodb')),
 CHECK ("status" IN ('PROVISIONING','ACTIVE','DELETING','FAILED')),
 CHECK ("databaseName" ~ '^txd_[a-f0-9]{24}$')
);
CREATE INDEX "ServiceDatabase_serviceId_status_idx" ON "ServiceDatabase"("serviceId","status");
CREATE INDEX "ServiceDatabase_hostId_status_idx" ON "ServiceDatabase"("hostId","status");
CREATE TABLE "ServiceDatabaseUser" (
 "id" TEXT PRIMARY KEY,
 "databaseId" TEXT NOT NULL REFERENCES "ServiceDatabase"("id") ON DELETE CASCADE,
 "username" TEXT NOT NULL UNIQUE, "grant" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'PROVISIONING',
 "credentialsEncrypted" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK ("grant" IN ('read','readwrite','admin')),
 CHECK ("status" IN ('PROVISIONING','ACTIVE','DELETING','FAILED')),
 CHECK ("username" ~ '^txu_[a-f0-9]{24}$')
);
CREATE INDEX "ServiceDatabaseUser_databaseId_idx" ON "ServiceDatabaseUser"("databaseId");
