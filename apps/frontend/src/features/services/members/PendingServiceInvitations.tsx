import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CheckCircle2, Mail, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ServiceInvitationSummary } from "@shared/types";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { ServiceInvitationCard } from "./components/ServiceInvitationCard";
export function PendingServiceInvitations() {
  const actor = useAuthStore((state) => state.user?.id);
  const session = useAuthStore((state) => state.sessionVersion);
  return (
    <InvitationList
      key={`${actor}:${session}`}
      actor={actor}
      session={session}
    />
  );
}
function InvitationList({
  actor,
  session,
}: {
  actor?: number;
  session: number;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const key = ["service-invitations", actor, session];
  const [notice, setNotice] = useState<{
    row: ServiceInvitationSummary;
    accepted: boolean;
  }>();
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      (
        await api.get<ServiceInvitationSummary[]>(
          "/services/invitations/pending",
          { signal },
        )
      ).data,
    enabled: actor !== undefined,
    staleTime: 30000,
    retry: false,
  });
  const rows = query.data ?? [];
  if (actor === undefined || (!rows.length && !notice && !query.isError))
    return null;
  return (
    <section
      aria-label={t("serviceMembers.received")}
      className="overflow-hidden rounded-2xl border border-primary/25 bg-surface"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <Mail size={18} className="text-primary" aria-hidden="true" />
          {t("serviceMembers.received")}
        </h2>
        <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs text-primary">
          {t("serviceMembers.receivedCount", { count: rows.length })}
        </span>
      </header>
      {query.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm text-amber-300"
        >
          {t("serviceMembers.loadFailed")}
          <button
            type="button"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
            className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2"
          >
            <RefreshCw size={14} />
            {t("common.refresh")}
          </button>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-emerald-400/5 px-5 py-3 text-sm"
        >
          <span className="flex items-center gap-2 text-emerald-300">
            <CheckCircle2 size={17} aria-hidden="true" />
            {t(
              notice.accepted
                ? "serviceMembers.acceptedNotice"
                : "serviceMembers.declinedNotice",
              { name: notice.row.serviceName ?? notice.row.serviceId },
            )}
          </span>
          {notice.accepted && (
            <Link
              className="rounded-lg border border-emerald-400/25 px-3 py-2 font-medium text-emerald-300 hover:bg-emerald-400/10"
              to={`/services/${encodeURIComponent(notice.row.serviceId)}`}
            >
              {t("serviceMembers.openService")}
            </Link>
          )}
        </div>
      )}
      <div className="divide-y divide-border-subtle">
        {rows.map((row) => (
          <ServiceInvitationCard
            key={row.id}
            invitation={row}
            onDecide={async (accepted) => {
              await api.post(
                `/services/invitations/${encodeURIComponent(row.id)}/${accepted ? "accept" : "decline"}`,
              );
              await client.cancelQueries({ queryKey: key });
              client.setQueryData<ServiceInvitationSummary[]>(key, (current) =>
                current?.filter((item) => item.id !== row.id),
              );
              setNotice({ row, accepted });
              if (accepted) {
                void client.invalidateQueries({
                  queryKey: ["user-services", actor],
                });
                void client.invalidateQueries({
                  queryKey: ["service-artwork", "cards", actor, session],
                });
              }
            }}
          />
        ))}
      </div>
    </section>
  );
}
