CREATE TABLE "AccountEmailChange" (
  "id" UUID PRIMARY KEY,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "oldEmail" VARCHAR(254) NOT NULL,
  "newEmail" VARCHAR(254) NOT NULL,
  "securityFingerprint" VARCHAR(64) NOT NULL,
  "tokenHash" VARCHAR(64) NOT NULL UNIQUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  CHECK ("expiresAt" > "createdAt"),
  CHECK ("oldEmail" <> "newEmail")
);
CREATE INDEX "AccountEmailChange_userId_createdAt_idx" ON "AccountEmailChange"("userId", "createdAt" DESC);
CREATE TABLE "AccountApiKey" (
  "id" UUID PRIMARY KEY,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "label" VARCHAR(64) NOT NULL,
  "prefix" VARCHAR(20) NOT NULL,
  "secretHash" VARCHAR(64) NOT NULL UNIQUE,
  "scopes" TEXT[] NOT NULL,
  "serviceIds" TEXT[] NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "lastUsedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  CHECK ("expiresAt" > "createdAt"),
  CHECK (cardinality("scopes") BETWEEN 1 AND 5 AND "scopes" <@ ARRAY['services:read','resources:read','power:start','power:stop','power:restart']::text[]),
  CHECK (cardinality("serviceIds") BETWEEN 1 AND 50)
);
CREATE INDEX "AccountApiKey_userId_createdAt_idx" ON "AccountApiKey"("userId", "createdAt" DESC);
CREATE TABLE "AccountSshKey" (
  "id" UUID PRIMARY KEY,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "label" VARCHAR(64) NOT NULL,
  "publicKey" VARCHAR(4096) NOT NULL,
  "fingerprint" VARCHAR(100) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3)
);
CREATE INDEX "AccountSshKey_userId_createdAt_idx" ON "AccountSshKey"("userId", "createdAt" DESC);
CREATE UNIQUE INDEX "AccountSshKey_active_fingerprint" ON "AccountSshKey"("userId", "fingerprint") WHERE "revokedAt" IS NULL;
