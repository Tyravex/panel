import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ArrowRightLeft, RefreshCw, ShieldCheck } from "lucide-react";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import type { AdminService, ServiceTransferSummary } from "@shared/types";
import { serviceTransfersApi } from "./api/serviceTransfersApi";
import { TransferProgress } from "./components/TransferProgress";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";

export function ServiceTransfers({
  service,
  onTransferred,
}: {
  service: AdminService;
  onTransferred?: () => void;
}) {
  const { t } = useTranslation();
  const tr = (key: string) => t(`services.transfers.${key}`);
  const privateAddresses = usePrivateValue("address");
  const userId = useAuthStore((state) => state.user?.id);
  const [target, setTarget] = useState("");
  const [address, setAddress] = useState("");
  const [port, setPort] = useState("");
  const [copyBackups, setCopyBackups] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [preview, setPreview] = useState<ServiceTransferSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const query = useQuery({
    queryKey: ["service-transfers", service.id, userId],
    queryFn: ({ signal }) => serviceTransfersApi.view(service.id, signal),
    retry: false,
    refetchInterval: (query) => (query.state.data?.active ? 2500 : false),
  });
  const selected = query.data?.nodes.find((node) => node.id === target);
  const active = query.data?.active;
  const switchedTarget =
    (active?.cutoverAt ? active.targetNodeId : undefined) ??
    query.data?.history.find((item) => item.cutoverAt)?.targetNodeId;
  useEffect(() => {
    if (switchedTarget && switchedTarget !== service.nodeId) onTransferred?.();
  }, [switchedTarget, service.nodeId, onTransferred]);
  const changed = () => {
    setPreview(null);
    setConfirmation("");
  };
  const message = (reason: unknown) => {
    const code = getApiErrorMessage(reason);
    return /^[A-Z_0-9]{1,95}$/.test(code)
      ? t(`services.transfers.errors.${code}`, {
          defaultValue: tr("unknownError"),
        })
      : tr("unknownError");
  };
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      await query.refetch();
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }
  const input =
    "w-full rounded-lg border border-border-subtle bg-bg px-3 py-2 text-sm disabled:opacity-40";
  const button =
    "rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40";
  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-xl border border-border-subtle bg-surface p-4">
        <header className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-semibold">
            <ArrowRightLeft size={18} />
            {tr("title")}
          </h2>
          <button
            className={button}
            disabled={busy || query.isFetching}
            onClick={() => {
              onTransferred?.();
              void query.refetch();
            }}
            aria-label={t("common.refresh")}
          >
            <RefreshCw size={16} />
          </button>
        </header>
        <p className="text-sm leading-6 text-text-secondary">
          {tr("description")}
        </p>
        <div className="rounded-lg border border-amber-400/25 bg-amber-400/5 p-3 text-xs leading-5 text-amber-200">
          {tr("safetyNote")}
        </div>
        {(error || query.isError) && (
          <p role="alert" className="text-sm text-red-300">
            {error || message(query.error)}
          </p>
        )}
        {query.isPending && <p role="status">{t("common.loading")}</p>}
        {query.data && !query.data.ready && (
          <p role="alert" className="text-sm text-amber-300">
            {tr("migrationRequired")}
          </p>
        )}
        {query.data?.ready && !active && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                setPreview(
                  await serviceTransfersApi.preview(service.id, {
                    targetNodeId: target,
                    ...(address ? { targetAddressId: address } : {}),
                    ...(port ? { targetPort: Number(port) } : {}),
                    copyBackups,
                    expectedUpdatedAt: service.updatedAt,
                  }),
                );
                setConfirmation("");
              });
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                {tr("target")}
                <select
                  className={input}
                  value={target}
                  disabled={busy}
                  required
                  onChange={(event) => {
                    setTarget(event.target.value);
                    setAddress("");
                    changed();
                  }}
                >
                  <option value="">{tr("chooseNode")}</option>
                  {query.data.nodes
                    .filter((node) => node.id !== service.nodeId)
                    .map((node) => (
                      <option
                        key={node.id}
                        value={node.id}
                        disabled={!node.connected || !node.capable}
                      >
                        {node.name}
                        {!node.connected
                          ? ` · ${tr("offline")}`
                          : !node.capable
                            ? ` · ${tr("agentUpdateRequired")}`
                            : ""}
                      </option>
                    ))}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                {tr("address")}
                <select
                  className={input}
                  value={address}
                  disabled={busy || !selected}
                  onChange={(event) => {
                    setAddress(event.target.value);
                    changed();
                  }}
                >
                  <option value="">{tr("defaultAddress")}</option>
                  {selected?.addresses.map((item) => (
                    <option key={item.id} value={item.id}>
                      {privateAddresses
                        ? t("Navbar.Privacy.hiddenAddress")
                        : (item.alias ?? item.host)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs">
                {tr("port")}
                <input
                  className={input}
                  type="number"
                  min={1024}
                  max={65535}
                  value={port}
                  disabled={busy}
                  placeholder={tr("preservePort")}
                  onChange={(event) => {
                    setPort(event.target.value);
                    changed();
                  }}
                />
              </label>
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input
                className="mt-1 accent-primary"
                type="checkbox"
                checked={copyBackups}
                disabled={busy}
                onChange={(event) => {
                  setCopyBackups(event.target.checked);
                  changed();
                }}
              />
              <span>
                {tr("copyBackups")}
                <span className="mt-1 block text-xs text-text-secondary">
                  {tr("backupNote")}
                </span>
              </span>
            </label>
            <button
              className={button}
              disabled={
                busy ||
                !selected?.capable ||
                !selected.connected ||
                service.installStatus !== "INSTALLED"
              }
              type="submit"
            >
              {tr("preview")}
            </button>
          </form>
        )}
      </section>
      {preview && !active && (
        <section className="space-y-4 rounded-xl border border-primary/30 bg-surface p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck size={18} />
            {tr("plan")}
          </h3>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-text-secondary">{tr("sourcePorts")}</dt>
              <dd>
                {preview.sourcePorts
                  .map((port) => `${port.hostPort}/${port.protocol}`)
                  .join(", ") || tr("noPorts")}
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">{tr("targetPorts")}</dt>
              <dd>
                {preview.targetPorts
                  .map((port) => `${port.hostPort}/${port.protocol}`)
                  .join(", ") || tr("noPorts")}
              </dd>
            </div>
          </dl>
          <p className="text-xs text-text-secondary">{tr("planNote")}</p>
          <label className="block space-y-1 text-xs">
            {t("services.transfers.confirmation", { name: service.name })}
            <input
              className={input}
              autoComplete="off"
              value={confirmation}
              disabled={busy}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </label>
          <button
            className="rounded-lg bg-primary px-4 py-2 text-sm text-white disabled:opacity-40"
            disabled={busy || confirmation !== service.name}
            onClick={() =>
              void run(async () => {
                await serviceTransfersApi.apply(
                  service.id,
                  preview.id,
                  confirmation,
                );
                setPreview(null);
              })
            }
          >
            {tr("apply")}
          </button>
        </section>
      )}
      {active && (
        <TransferProgress
          transfer={active}
          nodes={query.data?.nodes ?? []}
          busy={busy}
          onControl={(action) =>
            void run(async () => {
              await serviceTransfersApi.control(service.id, active.id, action);
            })
          }
        />
      )}
      {!!query.data?.history.length && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">{tr("history")}</h2>
          {query.data.history
            .filter((item) => item.id !== active?.id)
            .map((item) => (
              <TransferProgress
                key={item.id}
                transfer={item}
                nodes={query.data?.nodes ?? []}
                busy={busy}
                onControl={(action) =>
                  void run(async () => {
                    await serviceTransfersApi.control(
                      service.id,
                      item.id,
                      action,
                    );
                  })
                }
              />
            ))}
        </section>
      )}
    </div>
  );
}
