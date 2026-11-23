-- Preserve all existing Minecraft TCP allocations while allowing Steam game UDP ports.
ALTER TABLE "ServicePortAllocation" DROP CONSTRAINT "ServicePortAllocation_port_check";
ALTER TABLE "ServicePortAllocation" ADD CONSTRAINT "ServicePortAllocation_port_check"
  CHECK ("hostPort" BETWEEN 1024 AND 65535 AND "protocol" IN ('tcp', 'udp'));
