import type { ProjectFilesState } from "@shared/types";
export type { ProjectFilesState } from "@shared/types";
import { api } from "@/shared/api/client";
export function projectFilesApi(administrative: boolean) {
  const url = (id: string) =>
    `${administrative ? "/admin" : ""}/services/${encodeURIComponent(id)}/project-files`;
  return {
    async get(id: string): Promise<ProjectFilesState> {
      return (await api.get(url(id))).data;
    },
    async upload(
      id: string,
      path: string,
      file: File,
      revision: string,
      signal?: AbortSignal,
    ): Promise<ProjectFilesState> {
      const body = new FormData();
      body.append("path", path);
      body.append("expectedUpdatedAt", revision);
      body.append("file", file);
      return (await api.post(`${url(id)}/upload`, body, { signal })).data;
    },
    async remove(
      id: string,
      path: string,
      revision: string,
    ): Promise<ProjectFilesState> {
      return (
        await api.post(`${url(id)}/remove`, {
          path,
          expectedUpdatedAt: revision,
        })
      ).data;
    },
  };
}
