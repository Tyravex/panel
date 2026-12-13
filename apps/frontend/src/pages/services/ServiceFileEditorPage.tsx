import { useAuthStore } from "@/app/store/auth.store";
import { useServicePermission } from "@/features/services/access/ServiceAccessContext";
import { useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { invalidateBotIdentityQueries } from "@/features/services/identity/hooks/botIdentityQueryPolicy";
import { useTranslation } from "react-i18next";
import { ServiceFileEditor } from "@/features/service-files/components/ServiceFileEditor";
import {
  workspaceCommand,
  decodeText,
  uploadRuntimeFile,
  type FileContent,
} from "@/features/services/workspace/api/workspaceApi";
import { workspaceError } from "@/features/services/workspace/lib/workspaceError";

export function ServiceFileEditorPage() {
  const userId = useAuthStore((state) => state.user?.id);
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const path = params.get("path") ?? "";
  const navigate = useNavigate();
  const client = useQueryClient();
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ["runtime-file-content", id, path, userId],
    queryFn: async ({ signal }) => {
      const data = await workspaceCommand<FileContent>(
        id,
        "files.read",
        { path },
        signal,
      );
      return { ...data, text: decodeText(data.contentBase64) };
    },
    enabled: !!id && path.startsWith("/"),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    gcTime: 0,
  });
  return (
    <div className="space-y-4">
      <Link to={`/services/${id}?section=files`} className="text-primary">
        ← {t("services.live.files")}
      </Link>
      {query.isPending ? (
        <p>{t("common.loading")}</p>
      ) : query.isError ? (
        <p role="alert">{workspaceError(query.error, t)}</p>
      ) : (
        <>
          {path === "/server.properties" && (
            <p
              role="note"
              className="rounded-xl border border-primary/25 bg-primary/5 p-4 text-sm text-text-secondary"
            >
              {t("services.live.managedMinecraftNetwork")}
            </p>
          )}
          <LoadedEditor
            key={`${id}:${path}:${query.data.revision}`}
            data={query.data}
            path={path}
            back={() => navigate(`/services/${id}?section=files`)}
            save={async (content, hash) => {
              const result = await uploadRuntimeFile(
                id,
                path,
                new File([content], path.split("/").pop() || "file"),
                hash,
              );
              await Promise.all([
                invalidateBotIdentityQueries(client, id).catch(() => {}),
                client.invalidateQueries({ queryKey: ["runtime-files", id] }),
                client.invalidateQueries({ queryKey: ["minecraft-tools", id] }),
              ]);
              return {
                hash: result.data.sha256,
                content:
                  typeof result.data.contentBase64 === "string"
                    ? decodeText(result.data.contentBase64)
                    : content,
              };
            }}
          />
        </>
      )}
    </div>
  );
}
function LoadedEditor({
  data,
  path,
  back,
  save,
}: {
  data: FileContent & { text: string };
  path: string;
  back: () => void;
  save: (
    text: string,
    hash: string,
  ) => Promise<{ hash: string; content: string }>;
}) {
  const [hash, setHash] = useState(data.sha256);
  const writable = useServicePermission("service:files:write");
  return (
    <ServiceFileEditor
      fileName={path.split("/").pop() ?? path}
      filePath={path}
      initialContent={data.text}
      isDemoMode={false}
      writable={writable}
      onBack={back}
      onSave={async (text) => {
        if (!writable) throw new Error("FORBIDDEN");
        const result = await save(text, hash);
        setHash(result.hash);
        return result.content;
      }}
    />
  );
}
