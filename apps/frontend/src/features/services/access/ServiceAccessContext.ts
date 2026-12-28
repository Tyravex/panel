// Keep both legacy extensions available for Vite graphs created before or during the move.
// The entity module owns the only context instance; this entry point adds no state.
export {
  ServiceAccessContext,
  useServicePermission,
} from "@/entities/service/model/ServiceAccessContext";
