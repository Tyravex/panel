import { softwareApi } from "../api/softwareApi";
import { useServiceSoftware } from "@/features/services/software/hooks/useServiceSoftware";
import { softwareError } from "@/features/services/software/lib/softwareError";
import { useScopedState } from "@/shared/lib/state/useScopedState";
import type {
  SoftwareChangePreview as Preview,
  SoftwareAction,
} from "@shared/types";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

/** Owns requests and form transitions; the route component only composes this feature. */
export function useSoftwareChange({
  admin = false,
  versionOnly = false,
}: {
  admin?: boolean;
  versionOnly?: boolean;
}) {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const client = useQueryClient();
  const servicePath = `${admin ? "/admin" : ""}/services/${id}`;
  const destination = versionOnly ? "version" : "software";
  const action = (
    versionOnly
      ? "CHANGE"
      : ["CHANGE", "REINSTALL", "RESET", "RESTORE", "ADOPT"].includes(
            params.get("action") ?? "",
          )
        ? params.get("action")
        : "CHANGE"
  ) as SoftwareAction;
  // Catalog links only prefill the form; the existing plan and backup flow remains mandatory.
  const [engine, setEngine] = useState(() => {
    const value = params.get("engine") ?? "";
    return ["fabric", "forge", "neoforge"].includes(value) ? value : "";
  });
  const [eggId, setEggId] = useState("");
  const [gameVersion, setGameVersion] = useState<string | null>(() => {
    const value = params.get("gameVersion") ?? "";
    return /^[A-Za-z0-9][A-Za-z0-9._+-]{0,99}$/.test(value) ? value : null;
  });
  const [engineVersion, setEngineVersion] = useState(() => {
    const value = params.get("engineVersion") ?? "";
    return /^[A-Za-z0-9][A-Za-z0-9._+-]{0,99}$/.test(value) ? value : "";
  });
  const [startAfter, setStartAfter] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewRevision, setPreviewRevision] = useState("");
  const [previewContext, setPreviewContext] = useState("");

  const [busy, setBusy] = useState(false);
  const query = useServiceSoftware(id, true, admin, busy);
  const [error, setError] = useState("");
  const view = query.data;
  const [expired, setExpired] = useScopedState([preview], false);
  useEffect(() => {
    if (!preview?.expiresAt) return;
    const timeout = setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(preview.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [preview, setExpired]);
  const blockedByOperation =
    !!view?.active &&
    (action !== "RESTORE" || view.active.status === "EXECUTING");
  const chosenEngine = engine || view?.identity.engine || "";
  const chosenEgg =
    eggId ||
    view?.eggs.find((egg) => egg.engine === chosenEngine)?.id ||
    view?.egg?.id ||
    "";
  const requestContext = JSON.stringify([
    id,
    admin,
    action,
    params.get("restore"),
    chosenEngine,
    chosenEgg,
    gameVersion ?? view?.identity.gameVersion ?? "",
    engineVersion,
    startAfter,
  ]);
  const usablePreview =
    preview &&
    !expired &&
    view?.expectedUpdatedAt === previewRevision &&
    previewContext === requestContext &&
    !blockedByOperation
      ? preview
      : null;
  const fieldClass =
    "mt-2 w-full rounded-xl border border-border-subtle bg-background px-3 py-3";
  const change = () => {
    setPreview(null);
    setError("");
  };
  const showError = (e: unknown) => {
    return softwareError(e, t);
  };

  const prepareChange = async () => {
    if (!view || busy) return;

    setBusy(true);
    setError("");
    try {
      setPreviewRevision(view.expectedUpdatedAt);
      setPreviewContext(requestContext);
      setPreview(null);
      setPreview(
        await softwareApi.preview(
          id,
          {
            expectedUpdatedAt: view.expectedUpdatedAt,
            action,
            target: {
              eggId: chosenEgg,
              engine: chosenEngine,
              management: action === "ADOPT" ? "CUSTOM" : "MANAGED",
              ...(view.identity.family === "minecraft"
                ? {
                    gameVersion: gameVersion ?? view.identity.gameVersion ?? "",
                    ...(engineVersion ? { engineVersion } : {}),
                  }
                : {}),
            },
            startAfter,
            ...(params.get("restore")
              ? { restoreOperationId: params.get("restore")! }
              : {}),
          },
          admin,
        ),
      );
    } catch (e) {
      setError(showError(e));
    } finally {
      setBusy(false);
    }
  };

  const applyChange = async () => {
    if (!view || busy || !usablePreview) return;

    setBusy(true);
    setError("");
    try {
      const confirmedName =
        action === "RESET" ? confirmation : view.serviceName;
      if (admin)
        await softwareApi.apply(
          id,
          usablePreview.id,
          confirmedName,
          true,
          action === "RESET",
        );
      else await softwareApi.apply(id, usablePreview.id, confirmedName);
      await Promise.all(
        [
          "service-software",
          "user-service",
          "user-services",
          "service-installation-readiness",
          "service-runtime",
          "service-network",
        ].map((key) => client.invalidateQueries({ queryKey: [key] })),
      );
      navigate(`${servicePath}/${destination}`);
    } catch (e) {
      setError(showError(e));
      void client.invalidateQueries({
        queryKey: ["service-software", id],
      });
    } finally {
      setBusy(false);
    }
  };

  return {
    id,
    t,
    servicePath,
    destination,
    action,
    engine,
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
    preview,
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
  };
}
