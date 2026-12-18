CREATE TABLE "NotificationDelivery" (
 "id" TEXT PRIMARY KEY,
 "notificationId" INTEGER NOT NULL REFERENCES "Notification"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "channel" VARCHAR(16) NOT NULL CHECK ("channel" IN ('email','discord')),
 "deliveryRevision" INTEGER NOT NULL CHECK ("deliveryRevision">0),
 "status" VARCHAR(16) NOT NULL DEFAULT 'QUEUED' CHECK ("status" IN ('QUEUED','RUNNING','ACCEPTED','FAILED','SKIPPED','SILENCED','CANCELLED')),
 "attempts" INTEGER NOT NULL DEFAULT 0 CHECK ("attempts">=0),
 "leaseToken" TEXT,
 "leaseUntil" TIMESTAMP(3),
 "lastErrorCode" VARCHAR(100),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "NotificationDelivery_notificationId_channel_deliveryRevision_key" ON "NotificationDelivery"("notificationId","channel","deliveryRevision");
CREATE INDEX "NotificationDelivery_status_createdAt_id_idx" ON "NotificationDelivery"("status","createdAt","id");
CREATE TABLE "NotificationDeliveryAttempt" (
 "id" TEXT PRIMARY KEY,
 "deliveryId" TEXT NOT NULL REFERENCES "NotificationDelivery"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "attempt" INTEGER NOT NULL CHECK ("attempt">0),
 "status" VARCHAR(16) NOT NULL CHECK ("status" IN ('RUNNING','ACCEPTED','FAILED','SKIPPED','SILENCED','CANCELLED')),
 "errorCode" VARCHAR(100),
 "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "finishedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "NotificationDeliveryAttempt_deliveryId_attempt_key" ON "NotificationDeliveryAttempt"("deliveryId","attempt");
