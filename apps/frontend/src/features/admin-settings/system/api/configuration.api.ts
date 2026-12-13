import { api } from "@/shared/api/client";
import type {
  ConfigurationSection,
  ConfigurationRecord,
  ConfigurationPreview,
  ConfigurationRevision,
  ConfigurationExport,
} from "@shared/types";
export const configurationApi = {
  read: <K extends ConfigurationSection>(section: K, signal: AbortSignal) =>
    api
      .get<
        ConfigurationRecord<K>
      >(`/admin/configuration/${section}`, { signal })
      .then((response) => response.data),
  preview: (
    section: ConfigurationSection,
    value: unknown,
    expectedVersion: number,
  ) =>
    api
      .post<ConfigurationPreview>(`/admin/configuration/${section}/preview`, {
        value,
        expectedVersion,
      })
      .then((response) => response.data),
  save: (
    section: ConfigurationSection,
    value: unknown,
    expectedVersion: number,
    confirmationPassword: string,
  ) =>
    api
      .patch<ConfigurationRecord>(`/admin/configuration/${section}`, {
        value,
        expectedVersion,
        confirmationPassword,
      })
      .then((response) => response.data),
  history: (section: ConfigurationSection, page: number, signal: AbortSignal) =>
    api
      .get<
        ConfigurationRevision[]
      >(`/admin/configuration/${section}/history`, { params: { page }, signal })
      .then((response) => response.data),
  export: (section: ConfigurationSection) =>
    api
      .post<ConfigurationExport>(`/admin/configuration/${section}/export`)
      .then((response) => response.data),
};
