import { useState } from "react";
import { isAxiosError } from "axios";
import { RotateCcw, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  PANEL_RESET_GROUPS,
  type PanelResetGroup,
  type PanelResetPlan,
  type PanelResetMode,
} from "@shared/types";
import { resetApi } from "./reset.api";
import { ResetReview } from "./ResetReview";
import { ResetProgress } from "./ResetProgress";

export function PanelReset() {
  const { t } = useTranslation();
  const [keep, setKeep] = useState<PanelResetGroup[]>([...PANEL_RESET_GROUPS]);
  const [plan, setPlan] = useState<PanelResetPlan>(),
    [receipt, setReceipt] = useState<{ id: string; receipt: string }>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const fail = (failure: unknown) => {
    const code: unknown = isAxiosError(failure)
      ? failure.response?.data?.message
      : undefined;
    setError(
      typeof code === "string" && /^[A-Z_]+$/.test(code)
        ? t(`panelReset.errors.${code}`, {
            defaultValue: t("panelReset.genericError"),
          })
        : t("panelReset.genericError"),
    );
  };
  const preview = async (mode: PanelResetMode) => {
    setBusy(true);
    setError("");
    try {
      setPlan(
        await resetApi.preview({ mode, keep: mode === "full" ? [] : keep }),
      );
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(false);
    }
  };
  const execute = async (
    confirmation: string,
    password: string,
    mfa: string,
  ) => {
    if (!plan) return;
    setBusy(true);
    setError("");
    try {
      setReceipt(await resetApi.execute(plan.id, confirmation, password, mfa));
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(false);
    }
  };
  if (receipt) return <ResetProgress {...receipt} />;
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">{t("panelReset.title")}</h1>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          {t("panelReset.description")}
        </p>
      </header>
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/40 p-4 text-sm text-red-400"
        >
          {error}
        </p>
      )}
      {plan ? (
        <ResetReview
          key={plan.id}
          plan={plan}
          busy={busy}
          onCancel={() => {
            setPlan(undefined);
            setError("");
          }}
          onExecute={execute}
        />
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <section className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-6">
            <RotateCcw className="text-primary" aria-hidden="true" />
            <h2 className="text-lg font-semibold">
              {t("panelReset.selective")}
            </h2>
            <p className="text-sm text-text-secondary">
              {t("panelReset.selectiveHelp")}
            </p>
            <fieldset className="space-y-3">
              <legend className="mb-3 text-sm font-medium">
                {t("panelReset.chooseKeep")}
              </legend>
              {PANEL_RESET_GROUPS.map((group) => (
                <label
                  key={group}
                  className="flex cursor-pointer items-start gap-3 rounded-xl border border-border-subtle bg-background p-3"
                >
                  <input
                    type="checkbox"
                    checked={keep.includes(group)}
                    disabled={busy}
                    onChange={(event) =>
                      setKeep((current) =>
                        event.target.checked
                          ? [...current, group]
                          : current.filter((value) => value !== group),
                      )
                    }
                    className="mt-1 accent-primary"
                  />
                  <span>
                    <span className="block text-sm font-medium">
                      {t(`panelReset.groups.${group}.title`)}
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-text-secondary">
                      {t(`panelReset.groups.${group}.help`)}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
            <button
              disabled={busy}
              onClick={() => void preview("selective")}
              className="rounded-xl bg-primary px-4 py-2 text-sm text-white disabled:opacity-40"
            >
              {t("panelReset.prepareSelective")}
            </button>
          </section>
          <section className="space-y-5 rounded-2xl border border-red-500/40 bg-red-500/5 p-6">
            <Trash2 className="text-red-400" aria-hidden="true" />
            <h2 className="text-lg font-semibold">{t("panelReset.full")}</h2>
            <p className="text-sm leading-6 text-text-secondary">
              {t("panelReset.fullHelp")}
            </p>
            <p className="rounded-xl border border-red-500/30 p-4 text-sm text-red-400">
              {t("panelReset.remoteHelp")}
            </p>
            <button
              disabled={busy}
              onClick={() => void preview("full")}
              className="rounded-xl border border-red-500/50 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10 disabled:opacity-40"
            >
              {t("panelReset.prepareFull")}
            </button>
          </section>
        </div>
      )}
      <aside className="space-y-2 rounded-xl border border-border-subtle bg-surface p-4 text-sm leading-6 text-text-secondary">
        <p>{t("panelReset.alwaysKeep")}</p>
        <p>{t("panelReset.sessionHelp")}</p>
      </aside>
    </div>
  );
}
