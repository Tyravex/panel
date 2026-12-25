import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useEffect, useEffectEvent, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { environmentError } from "../lib/environmentError";
import {
  environmentDraftError,
  environmentVariables,
  type EnvironmentDraft,
} from "../lib/environmentDraft";
import type {
  EnvironmentFormMetadata,
  EnvironmentVariable,
  ServiceEnvironmentFormApi,
} from "../types";

export function useEnvironmentDraft(
  serviceId: string,
  api: ServiceEnvironmentFormApi,
  fallback: EnvironmentVariable[],
  onSaved?: () => Promise<unknown> | void,
) {
  const { t } = useTranslation();

  const [loading, setLoading] = useScopedState([api, serviceId], true);
  const [busy, setBusy] = useScopedState([api, serviceId], false);
  const [error, setError] = useScopedState([api, serviceId], "");
  const [saved, setSaved] = useScopedState([api, serviceId], false);
  const [metadata, setMetadata] =
    useScopedState<EnvironmentFormMetadata | null>([api, serviceId], null);
  const [values, setValues] = useScopedState<EnvironmentDraft>(
    [api, serviceId],
    {},
  );
  const [custom, setCustom] = useScopedState<string[]>([api, serviceId], []);
  const generation = useRef(0);
  const dirty = Object.keys(values).length > 0;
  const guard = useUnsavedChanges(dirty);
  const report = useEffectEvent((cause: unknown) =>
    setError(environmentError(cause, t)),
  );

  useEffect(() => {
    const current = ++generation.current;

    void api
      .load(serviceId)
      .then((data) => {
        if (current === generation.current) setMetadata(data);
      })
      .catch((cause) => {
        if (current === generation.current) report(cause);
      })
      .finally(() => {
        if (current === generation.current) setLoading(false);
      });
    return () => {
      generation.current = current + 1;
    };
  }, [api, serviceId, setLoading, setMetadata]);
  const variables = environmentVariables(metadata, fallback, custom);
  const discard = () => {
    setValues({});
    setCustom([]);
    setError("");
    setSaved(false);
    guard.markSaved();
  };
  const stage = (changes: EnvironmentDraft) => {
    const next = { ...values, ...changes };
    const problem = environmentDraftError(metadata, variables, next);
    if (problem) {
      setError(t(`services.environment.errors.${problem}`));
      return false;
    }
    setValues(next);
    setCustom((previous) => [
      ...new Set([...previous, ...Object.keys(changes)]),
    ]);
    setSaved(false);
    setError("");
    return true;
  };
  const reset = (name: string) => {
    setCustom((previous) => previous.filter((key) => key !== name));
    setValues((previous) => {
      const next = { ...previous };
      delete next[name];
      return next;
    });
    setSaved(false);
  };
  const refresh = async () => {
    const current = generation.current;
    const fresh = await api.load(serviceId);
    if (current === generation.current) setMetadata(fresh);
  };
  const save = async () => {
    if (!metadata || !dirty || loading || busy || metadata.editable === false)
      return;
    const current = generation.current;
    const problem = environmentDraftError(metadata, variables, values);
    if (problem) {
      setError(t(`services.environment.errors.${problem}`));
      return;
    }
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await api.save(serviceId, values);
      if (current !== generation.current) return;
      setValues({});
      setCustom([]);
      guard.markSaved();
      setSaved(true);
      // A failed refresh must not present an acknowledged write as an unsaved operation.
      await refresh();
      await onSaved?.();
    } catch (cause) {
      if (current === generation.current) setError(environmentError(cause, t));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  };
  return {
    metadata,
    variables,
    values,
    loading,
    busy,
    error,
    saved,
    dirty,
    count: Object.keys(values).length,
    stage,
    reset,
    discard,
    save,
    refresh,
  };
}
