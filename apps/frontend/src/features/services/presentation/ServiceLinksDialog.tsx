import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { serviceWebLinks, type ServicePresentationResult, type ServiceWebLinkKind, type ServiceSummary } from "@shared/types";
import { Modal } from "@/shared/ui/dialog/Modal";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { PrivateField } from "@/shared/privacy/ui/PrivateValue";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { servicePresentationApi } from "./api/servicePresentation.api";

export function ServiceLinksDialog({
  id,
  onClose,
  admin = false,
}: {
  id: string;
  onClose: () => void;
  admin?: boolean;
}) {
  const { t } = useTranslation();
  const userId = useAuthStore((state) => state.user?.id);
  const query = useQuery({
    queryKey: ["service-presentation", userId, id, admin],
    queryFn: ({ signal }) => servicePresentationApi.get(id, admin, signal),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 0,
    gcTime: 0,
  });
  const [busy, setBusy] = useState(false);
  const guard = useUnsavedChanges(false);
  const close = () => {
    if (!busy) guard.requestAction(onClose);
  };
  return (
    <Modal
      open
      title={t("dashboard.cards.editLinks")}
      description={t("dashboard.cards.linksHelp")}
      busy={busy}
      onClose={close}
    >
      {query.isPending ? (
        <p role="status">{t("common.loading")}</p>
      ) : query.isError ? (
        <p role="alert" className="text-status-danger">
          {t("dashboard.cards.linksLoadFailed")}
        </p>
      ) : (
        <LinksForm
          key={query.data.updatedAt}
          data={query.data}
          admin={admin}
          onBusy={setBusy}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}
function LinksForm({
  data,
  admin,
  onBusy,
  onClose,
}: {
  data: ServicePresentationResult;
  admin: boolean;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [urls, setUrls] = useState<Record<ServiceWebLinkKind, string>>({
    panel: data.links.find((link) => link.kind === "panel")?.url ?? "",
    website: data.links.find((link) => link.kind === "website")?.url ?? "",
    map: data.links.find((link) => link.kind === "map")?.url ?? "",
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const draft = Object.entries(urls)
    .filter(([, url]) => url.trim())
    .map(([kind, url]) => ({
      kind: kind as ServiceWebLinkKind,
      url: url.trim(),
    }));
  const dirty =
    draft.length !== data.links.length ||
    draft.some(
      (link) =>
        !data.links.some(
          (current) => current.kind === link.kind && current.url === link.url,
        ),
    );
  const guard = useUnsavedChanges(dirty);
  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        const links = serviceWebLinks(draft);
        if (!links) {
          setError("SERVICE_LINKS_INVALID");
          return;
        }
        setBusy(true);
        onBusy(true);
        setError("");
        try {
          const result = await servicePresentationApi.save(
            data.id,
            { links, expectedUpdatedAt: data.updatedAt },
            admin,
          );
          guard.markSaved();
          client.setQueriesData<ServiceSummary[]>(
            { queryKey: ["user-services"] },
            (rows) =>
              rows?.map((row) =>
                row.id === result.id
                  ? {
                      ...row,
                      webLinks: result.links,
                      updatedAt: result.updatedAt,
                    }
                  : row,
              ),
          );
          await Promise.all([
            client.invalidateQueries({ queryKey: ["user-services"] }),
            client.invalidateQueries({ queryKey: ["user-service"] }),
            client.invalidateQueries({
              queryKey: ["owner-service-configuration"],
            }),
            client.invalidateQueries({ queryKey: ["service-presentation"] }),
          ]);
          client.setQueriesData<ServicePresentationResult>(
            { queryKey: ["service-presentation"] },
            (current) => (current?.id === result.id ? result : current),
          );
          onClose();
        } catch (cause) {
          const code = getApiErrorMessage(cause);
          setError(
            code === "SERVICE_LINKS_INVALID" ||
              code === "SERVICE_LINKS_CONFLICT"
              ? code
              : "SERVICE_LINKS_FAILED",
          );
        } finally {
          setBusy(false);
          onBusy(false);
        }
      }}
    >
      {(["panel", "website", "map"] as const).map((kind) => (
        <label key={kind} className="block space-y-2 text-sm">
          <span className="font-semibold">
            {t(`dashboard.cards.linkKinds.${kind}`)}
          </span>
          <PrivateField>
            <input
              type="url"
              aria-label={t(`dashboard.cards.linkKinds.${kind}`)}
              placeholder="https://"
              value={urls[kind]}
              maxLength={2048}
              disabled={busy}
              onChange={(event) =>
                setUrls((previous) => ({
                  ...previous,
                  [kind]: event.target.value,
                }))
              }
              className="w-full rounded-xl border border-border-subtle bg-background px-3 py-2.5"
            />
          </PrivateField>
        </label>
      ))}
      {error && (
        <p role="alert" className="text-sm text-status-danger">
          {t(`dashboard.cards.linkErrors.${error}`)}
        </p>
      )}
      <div className="flex justify-end gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => guard.requestAction(onClose)}
          className="rounded-xl border border-border-subtle px-4 py-2"
        >
          {t("common.cancel")}
        </button>
        <button
          disabled={!dirty || busy}
          className="rounded-xl bg-primary px-4 py-2 font-semibold text-white disabled:opacity-40"
        >
          {busy ? t("common.loading") : t("common.save")}
        </button>
      </div>
    </form>
  );
}
