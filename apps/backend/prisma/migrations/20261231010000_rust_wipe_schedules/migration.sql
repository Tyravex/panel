-- Explicit opt-in Rust wipe actions reuse the existing journal and schedule reservation.
-- No schedule is enabled, created or executed by this migration.
ALTER TABLE "ServiceSchedule" DROP CONSTRAINT "ServiceSchedule_action_check";
ALTER TABLE "ServiceSchedule" ADD CONSTRAINT "ServiceSchedule_action_check"
 CHECK ("action" IN ('RESTART','STOP','BACKUP','RUST_WIPE_MAP','RUST_WIPE_ALL'));
