import { api } from "@/shared/api/client";
import type {
  AdminDatabaseHostDetails,
  DatabaseHostConfiguration,
  ServiceDatabaseHostSummary,
} from "@shared/types";

export const databaseHostsPath = "/admin/database-hosts";
export const adminDatabaseHostsApi = {
  async list(signal?: AbortSignal) {
    const data = (
      await api.get<{
        state: "ready" | "migration-required";
        hosts: ServiceDatabaseHostSummary[];
      }>(databaseHostsPath, { signal })
    ).data;
    // A proxy error page or an older API response must not crash the whole route.
    if (
      !data ||
      !["ready", "migration-required"].includes(data.state) ||
      !Array.isArray(data.hosts) ||
      data.hosts.some(
        (host) =>
          !host ||
          typeof host.id !== "string" ||
          typeof host.name !== "string" ||
          typeof host.engine !== "string" ||
          typeof host.hostname !== "string" ||
          !Number.isInteger(host.port) ||
          typeof host.enabled !== "boolean" ||
          !Number.isInteger(host.databaseCount),
      )
    )
      throw new Error("Invalid database host list response");
    return data;
  },
  async details(id: string, signal?: AbortSignal) {
    return (
      await api.get<AdminDatabaseHostDetails>(
        `${databaseHostsPath}/${encodeURIComponent(id)}`,
        { signal },
      )
    ).data;
  },
  async save(data: DatabaseHostConfiguration, id?: string) {
    return id
      ? api.patch(`${databaseHostsPath}/${encodeURIComponent(id)}`, data)
      : api.post(databaseHostsPath, data);
  },
  async test(id: string) {
    return api.post(`${databaseHostsPath}/${encodeURIComponent(id)}/test`);
  },
  async remove(id: string) {
    return api.delete(`${databaseHostsPath}/${encodeURIComponent(id)}`);
  },
};
