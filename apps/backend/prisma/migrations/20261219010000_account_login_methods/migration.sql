CREATE TABLE "UserPasskey" (
 "id" text PRIMARY KEY, "userId" integer NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
 "credentialId" varchar(1400) NOT NULL UNIQUE, "publicKey" bytea NOT NULL,
 "counter" bigint NOT NULL DEFAULT 0 CHECK ("counter">=0), "transports" text[] NOT NULL,
 "name" varchar(64) NOT NULL CHECK (length("name") BETWEEN 1 AND 64),
 "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "lastUsedAt" timestamp(3)
);
CREATE INDEX "UserPasskey_userId_idx" ON "UserPasskey"("userId");
CREATE TABLE "UserExternalIdentity" (
 "id" text PRIMARY KEY, "userId" integer NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
 "providerId" varchar(100) NOT NULL, "subject" varchar(255) NOT NULL,
 "label" varchar(120) NOT NULL, "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "UserExternalIdentity_providerId_subject_key" UNIQUE ("providerId","subject"),
 CONSTRAINT "UserExternalIdentity_userId_providerId_key" UNIQUE ("userId","providerId")
);
CREATE TABLE "LoginMethodChallenge" (
 "id" text PRIMARY KEY, "tokenHash" varchar(64) NOT NULL UNIQUE, "bindingHash" varchar(64) NOT NULL,
 "purpose" varchar(24) NOT NULL CHECK ("purpose" IN ('REGISTER','AUTHENTICATE','OAUTH','RESULT','MFA')),
 "userId" integer REFERENCES "User"(id) ON DELETE CASCADE, "sessionId" text, "providerId" varchar(100),
 "context" jsonb NOT NULL CHECK (jsonb_typeof("context")='object'),
 "expiresAt" timestamp(3) NOT NULL, "consumedAt" timestamp(3), "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "LoginMethodChallenge_expiresAt_idx" ON "LoginMethodChallenge"("expiresAt");
CREATE TABLE "AuthenticationMethodSettings" (
 "id" integer PRIMARY KEY DEFAULT 1 CHECK (id=1), "passkeysEnabled" boolean NOT NULL DEFAULT false,
 "version" integer NOT NULL DEFAULT 0 CHECK (version>=0), "updatedAt" timestamp(3) NOT NULL
);
