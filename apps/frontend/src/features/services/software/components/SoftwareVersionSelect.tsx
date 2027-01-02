import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { softwareApi } from "../api/softwareApi";
export function SoftwareVersionSelect({
  id,
  engine,
  value,
  onChange,
  admin,
  disabled,
  className,
}: {
  id: string;
  engine: string;
  value: string;
  onChange: (value: string) => void;
  admin: boolean;
  disabled: boolean;
  className: string;
}) {
  const { t } = useTranslation(),
    userId = useAuthStore((state) => state.user?.id),
    session = useAuthStore((state) => state.sessionVersion);
  const [channel, setChannel] = useState("release");
  const query = useQuery({
    queryKey: ["software-versions", userId, session, id, engine, admin],
    queryFn: ({ signal }) => softwareApi.versions(id, engine, signal, admin),
    enabled:
      !!userId &&
      [
        "vanilla",
        "paper",
        "folia",
        "canvas",
        "spongevanilla",
        "arclight",
        "fabric",
        "quilt",
      ].includes(engine),
    staleTime: 300000,
    retry: false,
  });
  const list = (query.data ?? []).filter(
    (row) => channel === "all" || row.channel === "release",
  );
  return (
    <div>
      <div className="mt-2 flex flex-wrap gap-2">
        <select
          aria-label={t("services.software.versionChannel")}
          value={channel}
          onChange={(event) => setChannel(event.target.value)}
          className="rounded-lg border border-border-subtle bg-background px-2 py-1 text-xs"
        >
          <option value="release">
            {t("services.software.releaseVersions")}
          </option>
          <option value="all">{t("services.software.allVersions")}</option>
        </select>
        {query.isError && (
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="text-xs text-primary"
          >
            {t("common.refresh")}
          </button>
        )}
      </div>
      <select
        aria-label={t("services.software.fields.gameVersion")}
        className={className}
        value={value}
        disabled={disabled || query.isFetching}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{t("services.minecraft.chooseVersion")}</option>
        {value && !list.some((row) => row.id === value) && (
          <option value={value}>
            {value} · {t("services.software.currentVersion")}
          </option>
        )}
        {list.map((row) => (
          <option key={row.id} value={row.id}>
            {row.id}
          </option>
        ))}
      </select>
      {query.isError && (
        <p role="status" className="mt-2 text-xs text-amber-300">
          {t("services.software.versionsUnavailable")}
        </p>
      )}
    </div>
  );
}
