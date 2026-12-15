import type {
  PanelReleaseStatus,
  PanelUpdateCheckHistory,
  PanelUpdateExecutorStatus,
  PanelUpdateInstallation,
} from "@shared/types";
import { api } from "@/shared/api/client";

export const panelUpdatesApi = {
  installer: (signal: AbortSignal) =>
    api
      .get<{
        executor: PanelUpdateExecutorStatus;
        operations: PanelUpdateInstallation[];
      }>("/admin/panel-updates/installer", { signal })
      .then((response) => response.data),
  plan: (version: string) =>
    api
      .post<PanelUpdateInstallation>("/admin/panel-updates/installer/plan", {
        version,
      })
      .then((response) => response.data),
  download: (version: string) =>
    api
      .post<PanelUpdateInstallation>(
        "/admin/panel-updates/installer/download",
        { version },
      )
      .then((response) => response.data),
  install: (input: {
    planId: string;
    planHash: string;
    confirmationPassword: string;
    approveMigrations: boolean;
    approvePrerelease: boolean;
  }) =>
    api
      .post<PanelUpdateInstallation>(
        "/admin/panel-updates/installer/install",
        input,
      )
      .then((response) => response.data),
  status: (signal: AbortSignal) =>
    api
      .get<PanelReleaseStatus>("/admin/panel-updates", { signal })
      .then((response) => response.data),
  check: () =>
    api
      .post<PanelReleaseStatus>("/admin/panel-updates/check")
      .then((response) => response.data),
  history: (page: number, signal: AbortSignal) =>
    api
      .get<
        PanelUpdateCheckHistory[]
      >("/admin/panel-updates/history", { signal, params: { page } })
      .then((response) => response.data),
};
