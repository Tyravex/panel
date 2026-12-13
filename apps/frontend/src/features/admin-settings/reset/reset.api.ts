import axios from "axios";
import { api } from "@/shared/api/client";
import type {
  PanelResetSelection,
  PanelResetPlan,
  PanelResetProgress,
} from "@shared/types";

export const resetApi = {
  preview: async (selection: PanelResetSelection) =>
    (await api.post<PanelResetPlan>("/admin/system/reset/preview", selection))
      .data,
  execute: async (
    id: string,
    confirmation: string,
    confirmationPassword: string,
    mfaCode: string,
  ) =>
    (
      await api.post<{ id: string; receipt: string }>(
        `/admin/system/reset/${id}/execute`,
        { confirmation, confirmationPassword, mfaCode },
      )
    ).data,
  // Use a separate client: an accepted reset invalidates sessions and changes the active API module.
  progress: async (id: string, receipt: string, signal?: AbortSignal) =>
    (
      await axios.get<PanelResetProgress>(
        `${api.defaults.baseURL}/setup/reset/${id}`,
        {
          headers: { "X-Tyravex-Reset-Receipt": receipt },
          signal,
          timeout: 5000,
        },
      )
    ).data,
};
