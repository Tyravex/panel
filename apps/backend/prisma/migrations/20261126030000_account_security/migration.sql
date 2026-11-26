ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);
ALTER TABLE "Session"
  ADD COLUMN "ipAddress" VARCHAR(64),
  ADD COLUMN "userAgent" VARCHAR(256),
  ADD COLUMN "mfaVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "reauthenticatedAt" TIMESTAMP(3),
  ADD COLUMN "refreshTokenHash" VARCHAR(64);
CREATE TABLE "UserMfa" (
  "userId" INTEGER NOT NULL PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE,
  "encryptedSecret" TEXT,
  "pendingSecret" TEXT,
  "pendingExpiresAt" TIMESTAMP(3),
  "enabledAt" TIMESTAMP(3),
  "lastCounter" BIGINT,
  "recoveryHashes" JSONB NOT NULL DEFAULT '[]',
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UserMfa_recovery_check" CHECK (jsonb_typeof("recoveryHashes") = 'array' AND jsonb_array_length("recoveryHashes") <= 10)
);
CREATE TABLE "AuthenticationChallenge" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tokenHash" VARCHAR(64) NOT NULL UNIQUE,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "purpose" VARCHAR(30) NOT NULL CHECK ("purpose" IN ('MFA_LOGIN','PASSWORD_RESET','EMAIL_VERIFY')),
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0 CHECK ("attempts" >= 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AuthenticationChallenge_userId_purpose_expiresAt_idx" ON "AuthenticationChallenge" ("userId","purpose","expiresAt");
CREATE INDEX "AuthenticationChallenge_expiresAt_idx" ON "AuthenticationChallenge" ("expiresAt");
