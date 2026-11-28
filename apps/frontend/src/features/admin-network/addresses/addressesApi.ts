import { api } from "@/shared/api/client";
import type { NodeAddressInput } from "@shared/types";

const root = (nodeId: string) =>
  `/admin/nodes/${encodeURIComponent(nodeId)}/network/addresses`;
export const addressesApi = {
  save: (nodeId: string, data: NodeAddressInput, id?: string) =>
    id
      ? api.patch(`${root(nodeId)}/${encodeURIComponent(id)}`, data)
      : api.post(root(nodeId), data),
  remove: (nodeId: string, id: string) =>
    api.delete(`${root(nodeId)}/${encodeURIComponent(id)}`),
};
