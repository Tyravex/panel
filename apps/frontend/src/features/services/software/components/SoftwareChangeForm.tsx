import { ArclightBuildSelect } from "../../minecraft/ArclightBuildSelect";
import { SoftwareChangePreview } from "@/features/services/software/components/SoftwareChangePreview";
import { SoftwareOperationProgress } from "@/features/services/software/components/SoftwareOperationProgress";
import { SoftwareRecoveryPanel } from "@/features/services/software/components/SoftwareRecoveryPanel";
import { SoftwareVersionSelect } from "@/features/services/software/components/SoftwareVersionSelect";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { Link } from "react-router-dom";
import { useSoftwareChange } from "../hooks/useSoftwareChange";
export function SoftwareChangeForm({
  admin = false,
  versionOnly = false,
}: {
  admin?: boolean;
  versionOnly?: boolean;
}) {
  const {
    id,
    t,
    servicePath,
    destination,
    action,
    setEngine,
    setEggId,
    gameVersion,
    setGameVersion,
    engineVersion,
    setEngineVersion,
    startAfter,
    setStartAfter,
    confirmation,
    setConfirmation,
    busy,
    query,
    error,
    view,
    blockedByOperation,
    chosenEngine,
    chosenEgg,
    usablePreview,
    fieldClass,
    change,
    prepareChange,
    applyChange,
  } = useSoftwareChange({ admin, versionOnly });
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link
        to={`${servicePath}/${destination}`}
        className="text-sm text-primary"
      >
        ←{" "}
        {t(
          versionOnly
            ? "services.minecraftTools.versionTitle"
            : "services.software.title",
        )}
      </Link>
      <h1 className="text-3xl font-bold">
        {t(`services.software.actions.${action}`)}
      </h1>
      {query.isPending && <p>{t("common.loading")}</p>}
      {query.isError && <p role="alert">{getApiErrorMessage(query.error)}</p>}
      {view && (
        <>
          {view.active && <SoftwareOperationProgress operation={view.active} />}
          <SoftwareRecoveryPanel view={view} admin={admin} />
          <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-6">
            <p className="text-sm text-text-secondary">
              {t(`services.software.actionHelp.${action}`)}
            </p>
            {action !== "RESTORE" && (
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="text-sm">
                  {t("services.software.fields.engine")}
                  <select
                    className={fieldClass}
                    value={chosenEngine}
                    disabled={busy}
                    onChange={(e) => {
                      setEngine(e.target.value);
                      setEggId(
                        view.eggs.find((egg) => egg.engine === e.target.value)
                          ?.id ?? "",
                      );
                      setEngineVersion("");
                      change();
                    }}
                  >
                    {view.engines.map((e) => (
                      <option
                        key={e.id}
                        value={e.id}
                        disabled={!e.available && action !== "ADOPT"}
                      >
                        {e.name}
                        {!e.available && action !== "ADOPT"
                          ? ` — ${t("services.software.unavailable")}`
                          : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  {t("services.software.fields.egg")}
                  <select
                    className={fieldClass}
                    value={chosenEgg}
                    disabled={busy || action === "ADOPT"}
                    onChange={(e) => {
                      setEggId(e.target.value);
                      change();
                    }}
                  >
                    {view.eggs
                      .filter((e) => !chosenEngine || e.engine === chosenEngine)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name} · {e.version}
                        </option>
                      ))}
                  </select>
                </label>
                {view.identity.family === "minecraft" && action !== "ADOPT" && (
                  <>
                    <div className="text-sm">
                      <span>{t("services.software.fields.gameVersion")}</span>
                      <SoftwareVersionSelect
                        id={id}
                        engine={chosenEngine}
                        admin={admin}
                        className={fieldClass}
                        value={gameVersion ?? view.identity.gameVersion ?? ""}
                        disabled={busy}
                        onChange={(value) => {
                          setGameVersion(value);
                          change();
                        }}
                      />
                    </div>
                    <label className="text-sm">
                      {t("services.software.fields.engineVersion")}
                      {chosenEngine === "arclight" ? (
                        <ArclightBuildSelect
                          className={fieldClass}
                          value={engineVersion}
                          disabled={busy}
                          onChange={(value) => {
                            setEngineVersion(value);
                            change();
                          }}
                        />
                      ) : (
                        <input
                          className={fieldClass}
                          value={engineVersion}
                          disabled={busy}
                          placeholder={t("services.software.latestStable")}
                          maxLength={80}
                          onChange={(e) => {
                            setEngineVersion(e.target.value);
                            change();
                          }}
                        />
                      )}
                    </label>
                  </>
                )}
              </div>
            )}
            <label className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={startAfter}
                disabled={busy || action === "ADOPT"}
                onChange={(e) => {
                  setStartAfter(e.target.checked);
                  change();
                }}
              />
              {t("services.software.startAfter")}
            </label>
            <button
              type="button"
              disabled={
                busy ||
                !view.canManage ||
                (action === "RESET" && view.canReset === false) ||
                !view.agentReady ||
                blockedByOperation
              }
              className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white disabled:opacity-40"
              onClick={prepareChange}
            >
              {busy ? t("common.loading") : t("services.software.preview")}
            </button>
          </section>
          {usablePreview && (
            <>
              <SoftwareChangePreview preview={usablePreview} />
              <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-6">
                {action === "RESET" && (
                  <label className="block text-sm text-red-200">
                    {t("services.software.confirmReset", {
                      name: view.serviceName,
                    })}
                    <input
                      className={fieldClass}
                      value={confirmation}
                      autoComplete="off"
                      onChange={(e) => setConfirmation(e.target.value)}
                    />
                  </label>
                )}
                <button
                  type="button"
                  disabled={
                    busy ||
                    blockedByOperation ||
                    !view.canManage ||
                    !view.agentReady ||
                    (action === "RESET" && confirmation !== view.serviceName)
                  }
                  className={`rounded-xl px-5 py-3 text-sm font-semibold text-white disabled:opacity-40 ${action === "RESET" ? "bg-red-600" : "bg-primary"}`}
                  onClick={applyChange}
                >
                  {busy
                    ? t("services.software.executing")
                    : t("services.software.apply")}
                </button>
                <p className="text-xs text-text-secondary">
                  {t("services.software.executionHelp")}
                </p>
              </section>
            </>
          )}
        </>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-400/30 p-4 text-sm text-red-200"
        >
          {error}
        </p>
      )}
    </div>
  );
}
