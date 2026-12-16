import type {
  RolePermission,
  RoleDefinition,
  AdminRole,
  RoleInput,
} from "@shared/types";
export type {
  RolePermission,
  RoleDefinition,
  AdminRole,
  RoleInput,
} from "@shared/types";
import { api } from "@/shared/api/client";

const baseUrl = "/admin/rbac/roles";

export const adminRolesApi = {
  async get(id: string, signal?: AbortSignal): Promise<AdminRole> {
    return (
      await api.get<AdminRole>(`${baseUrl}/${encodeURIComponent(id)}`, {
        signal,
      })
    ).data;
  },
  async list(signal?: AbortSignal): Promise<AdminRole[]> {
    return (await api.get<AdminRole[]>(baseUrl, { signal })).data;
  },
  async permissions(signal?: AbortSignal): Promise<RolePermission[]> {
    return (
      await api.get<RolePermission[]>("/admin/rbac/permissions", { signal })
    ).data;
  },
  async create(input: RoleInput): Promise<RoleDefinition> {
    return (await api.post<RoleDefinition>(baseUrl, input)).data;
  },
  async update(id: string, input: RoleInput): Promise<RoleDefinition> {
    return (
      await api.patch<RoleDefinition>(
        `${baseUrl}/${encodeURIComponent(id)}`,
        input,
      )
    ).data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`${baseUrl}/${encodeURIComponent(id)}`);
  },
};
