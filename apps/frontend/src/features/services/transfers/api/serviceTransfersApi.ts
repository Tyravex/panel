import { api } from "@/shared/api/client";
import type {
  ServiceTransferPreviewInput,
  ServiceTransferSummary,
  ServiceTransferView,
} from "@shared/types";

const root = (id: string) =>
  `/admin/services/${encodeURIComponent(id)}/transfers`;
export const serviceTransfersApi = {
  async view(id: string, signal?: AbortSignal): Promise<ServiceTransferView> {
    return (await api.get<ServiceTransferView>(root(id), { signal })).data;
  },
  async preview(
    id: string,
    input: ServiceTransferPreviewInput,
  ): Promise<ServiceTransferSummary> {
    return (
      await api.post<ServiceTransferSummary>(`${root(id)}/preview`, input)
    ).data;
  },
  async apply(
    id: string,
    transferId: string,
    confirmation: string,
  ): Promise<ServiceTransferSummary> {
    return (
      await api.post<ServiceTransferSummary>(
        `${root(id)}/${encodeURIComponent(transferId)}/apply`,
        { confirmation },
      )
    ).data;
  },
  async control(
    id: string,
    transferId: string,
    action: "cancel" | "resume",
  ): Promise<ServiceTransferSummary> {
    return (
      await api.post<ServiceTransferSummary>(
        `${root(id)}/${encodeURIComponent(transferId)}/${action}`,
      )
    ).data;
  },
};
