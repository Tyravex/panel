import { ArclightBuildSelect } from "./ArclightBuildSelect";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { MinecraftServiceConfiguration } from "@shared/types";
import { api } from "@/shared/api/client";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import { networkError } from "@/features/node-network/networkError";
import { isAxiosError } from "axios";
import { PrivateField } from "@/shared/privacy/ui/PrivateValue";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
import { ServiceAddressSelect } from "@/features/node-network/components/ServiceAddressSelect";
import { softwareError } from "../software/lib/softwareError";

export function MinecraftConfigurationForm({
  serviceId,
  admin = false,
  onSaved,
  networkManaged = false,
  networkPort,
  disabled = false,
}: {
  serviceId: string;
  admin?: boolean;
  networkManaged?: boolean;
  networkPort?: number;
  disabled?: boolean;
  onSaved?: () => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const privateAddresses = usePrivateValue();
  const [data, setData] = useState<MinecraftServiceConfiguration | null>(null);
  const [version, setVersion] = useState("");
  const [engineVersion, setEngineVersion] = useState("");
  const [port, setPort] = useState("25565");
  const [addressId, setAddressId] = useState("");
  const networkReadOnly = networkManaged || !admin;
  const selectedPort = networkManaged
    ? (networkPort ?? data?.allocatedPort ?? data?.configuration?.hostPort)
    : admin
      ? Number(port)
      : (data?.allocatedPort ?? data?.configuration?.hostPort);
  const hasAssignedPort = admin
    ? !!selectedPort
    : (data?.networkAllocated ?? !!selectedPort);
  const [eula, setEula] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const path = `${admin ? "/admin" : ""}/services/${encodeURIComponent(serviceId)}/minecraft`;
  const dirty =
    !!data &&
    (engineVersion !== (data.engineVersion ?? "") ||
      version !== (data.configuration?.version ?? "") ||
      (!networkReadOnly &&
        port !== String(data.configuration?.hostPort ?? 25565)) ||
      eula);
  const addressChanged =
    !networkReadOnly && addressId !== (data?.addressId ?? "");
  const unsaved = useUnsavedChanges(dirty || addressChanged);
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    void api
      .get<MinecraftServiceConfiguration>(path, { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return;
        setData(response.data);
        setVersion(response.data.configuration?.version ?? "");
        setEngineVersion(response.data.engineVersion ?? "");
        setPort(String(response.data.configuration?.hostPort ?? 25565));
        setAddressId(response.data.addressId ?? "");
        setEula(false);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(() => reason);
      });
    return () => controller.abort();
  }, [path]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (
      !data?.editable ||
      busy ||
      disabled ||
      !eula ||
      !version ||
      !hasAssignedPort
    )
      return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const response = await api.patch<MinecraftServiceConfiguration>(path, {
        expectedUpdatedAt: data.expectedUpdatedAt,
        version,
        ...(engineVersion ? { engineVersion } : {}),
        ...(admin ? { hostPort: selectedPort } : {}),
        eulaAccepted: true,
        ...(!networkReadOnly &&
        (addressId || data.addresses?.find((address) => address.isDefault)?.id)
          ? {
              addressId:
                addressId ||
                data.addresses?.find((address) => address.isDefault)?.id,
            }
          : {}),
      });
      setData(response.data);
      setEngineVersion(response.data.engineVersion ?? "");
      setEula(false);
      setSaved(true);
      unsaved.markSaved();
      await onSaved?.();
    } catch (reason) {
      setError(() => reason);
    } finally {
      setBusy(false);
    }
  };
  const errorMessage = !error
    ? ""
    : isAxiosError(error) &&
        String(error.response?.data?.message).startsWith("NETWORK_")
      ? networkError(error, t)
      : softwareError(error, t);
  const field =
    "w-full rounded-xl border border-border-subtle bg-background p-3 disabled:opacity-50";
  return (
    <section className="space-y-5 rounded-2xl border border-primary/30 bg-surface p-6">
      <h2 className="text-xl font-semibold">{t("services.minecraft.title")}</h2>
      <p className="text-sm text-text-secondary">
        {t("services.minecraft.help")}
      </p>
      {errorMessage && (
        <p role="alert" className="text-rose-300">
          {errorMessage}
        </p>
      )}
      {!data && !error && <p role="status">{t("common.loading")}</p>}
      {data && (
        <form className="space-y-5" onSubmit={(event) => void submit(event)}>
          <fieldset
            disabled={busy || disabled || !data.editable}
            className="grid gap-5 md:grid-cols-2"
          >
            <label className="space-y-2">
              <span>{t("services.minecraft.version")}</span>
              <select
                required
                className={field}
                value={version}
                onChange={(event) => {
                  setVersion(event.target.value);
                  setEngineVersion("");
                  setEula(false);
                  setSaved(false);
                }}
              >
                <option value="">
                  {t("services.minecraft.chooseVersion")}
                </option>
                {data.versions.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.id}
                    {entry.channel !== "release" ? ` (${entry.channel})` : ""}
                  </option>
                ))}
              </select>
            </label>
            {data.engine && data.engine !== "vanilla" && (
              <label className="space-y-2">
                <span>
                  {t("services.minecraft.engineBuild", { engine: data.engine })}
                </span>
                {data.engine === "arclight" ? (
                  <ArclightBuildSelect
                    className={field}
                    value={engineVersion}
                    onChange={setEngineVersion}
                  />
                ) : (
                  <input
                    className={field}
                    value={engineVersion}
                    onChange={(event) => setEngineVersion(event.target.value)}
                    placeholder={t("services.minecraft.latestCompatible")}
                    maxLength={80}
                  />
                )}
                <p className="text-xs text-text-secondary">
                  {t("services.minecraft.engineBuildHelp")}
                </p>
              </label>
            )}
            {!networkReadOnly && (
              <ServiceAddressSelect
                value={addressId}
                addresses={data.addresses ?? []}
                onChange={setAddressId}
              />
            )}
            {!networkReadOnly && (
              <div className="space-y-2">
                <div className="flex items-center gap-1">
                  <label htmlFor={`minecraft-port-${serviceId}`}>
                    {t("services.minecraft.port")}
                  </label>
                  <InfoTip label={t("network.portsInfo")}>
                    {t("network.minecraftPortHelp")}
                  </InfoTip>
                </div>
                <PrivateField>
                  <input
                    id={`minecraft-port-${serviceId}`}
                    list={`minecraft-ports-${serviceId}`}
                    required
                    className={field}
                    type="number"
                    min={1024}
                    max={65535}
                    step={1}
                    value={port}
                    onChange={(event) => setPort(event.target.value)}
                  />
                  <datalist id={`minecraft-ports-${serviceId}`}>
                    {!addressChanged &&
                      data.portOptions?.available.map((value) => (
                        <option key={value} value={value} />
                      ))}
                  </datalist>
                </PrivateField>
                {data.portOptions?.pooled && (
                  <p className="text-xs text-text-secondary">
                    {t(
                      data.portOptions.available.length
                        ? "network.availablePortHelp"
                        : "network.noAvailablePorts",
                    )}
                  </p>
                )}
              </div>
            )}
            {networkReadOnly && (
              <p className="text-sm text-text-secondary">
                {t("network.ui.adminManaged")}
              </p>
            )}
            {networkReadOnly && !hasAssignedPort && (
              <p className="text-sm text-amber-200">
                {t("network.ui.missingRequired")}
              </p>
            )}
            <label className="flex items-start gap-3 md:col-span-2">
              <input
                type="checkbox"
                checked={eula}
                onChange={(event) => setEula(event.target.checked)}
                className="mt-1"
              />
              <span>
                {t("services.minecraft.acceptEula")}{" "}
                <a
                  href="https://www.minecraft.net/en-us/eula"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline"
                >
                  Minecraft EULA
                </a>
              </span>
            </label>
          </fieldset>
          {data.configuration && (
            <p className="text-sm text-text-secondary">
              {data.configuration.hostPort === undefined
                ? t("services.minecraft.savedSoftwareConfiguration", {
                    version: data.configuration.version,
                    java: data.configuration.javaMajor,
                  })
                : t("services.minecraft.savedConfiguration", {
                    version: data.configuration.version,
                    java: data.configuration.javaMajor,
                    port: privateAddresses
                      ? t("Navbar.Privacy.hiddenAddress")
                      : data.configuration.hostPort,
                  })}
            </p>
          )}
          {!data.editable && (
            <div className="space-y-2">
              <p>{t("services.minecraft.locked")}</p>
              <p className="text-sm text-text-secondary">
                {t("services.minecraft.softwareHelp")}
              </p>
              <Link
                className="inline-block rounded-xl border border-primary/30 px-4 py-2 text-sm text-primary"
                to={`${admin ? "/admin" : ""}/services/${serviceId}/software`}
              >
                {t("services.software.title")}
              </Link>
            </div>
          )}
          {saved && (
            <p role="status" className="text-emerald-300">
              {t("services.minecraft.saved")}
            </p>
          )}
          <button
            type="submit"
            disabled={
              busy ||
              disabled ||
              !data.editable ||
              !eula ||
              !version ||
              !hasAssignedPort
            }
            className="rounded-xl bg-primary px-5 py-3 text-white disabled:opacity-40"
          >
            {t(busy ? "common.saving" : "common.save")}
          </button>
        </form>
      )}
    </section>
  );
}
