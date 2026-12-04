CREATE TABLE "ServiceInvitation" (
 "id" TEXT PRIMARY KEY,
 "serviceId" TEXT NOT NULL REFERENCES "Service"("id") ON DELETE CASCADE,
 "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
 "inviterId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
 "ownerId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
 "permissions" TEXT[] NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "expiresAt" TIMESTAMP(3) NOT NULL,
 "acceptedAt" TIMESTAMP(3),
 CONSTRAINT "ServiceInvitation_expiry_check" CHECK ("expiresAt" > "createdAt")
);
CREATE INDEX "ServiceInvitation_userId_expiresAt_idx" ON "ServiceInvitation"("userId", "expiresAt");
CREATE INDEX "ServiceInvitation_serviceId_userId_idx" ON "ServiceInvitation"("serviceId", "userId");
