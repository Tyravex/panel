-- User-authored presentation metadata is independent of provisioning state.
ALTER TABLE "Service" ADD COLUMN "description" TEXT;
ALTER TABLE "Service" ADD CONSTRAINT "Service_description_length_check"
CHECK ("description" IS NULL OR char_length("description") <= 1000);
