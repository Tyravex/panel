import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import type { ResolvedNotificationPreferences } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import {
  getNotificationPreferences,
  getServiceNotificationPreferences,
  saveNotificationPreferences,
  saveServiceNotificationPreferences,
} from "../api/preferences.api";
import {
  publishNotificationPreferences,
  useNotificationPreferencesStore,
} from "../model/notificationPreferences.store";

interface Snapshot {
  resolved: ResolvedNotificationPreferences;
  version: number;
  inherit: boolean;
  account?: ResolvedNotificationPreferences;
}
const comparable = (value: ResolvedNotificationPreferences) =>
  JSON.stringify({
    showSuccess: value.showSuccess,
    categories: value.categories,
    channels: value.channels,
    severities: value.severities,
    hideContent: value.hideContent,
    hideServiceName: value.hideServiceName,
    hideTechnicalDetails: value.hideTechnicalDetails,
    categoryOverrides: value.categoryOverrides,
    sound: value.sound,
    quietHours: value.quietHours,
  });

/** A personal draft belongs to one authenticated session and, optionally, one service. */
export function useNotificationPreferenceForm(
  serviceId?: string,
  administrative = false,
) {
  const userId = useAuthStore((state) => state.user?.id);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const identity = `${userId ?? "guest"}:${sessionVersion}:${administrative ? "administrative" : (serviceId ?? "account")}`;
  const [owner, setOwner] = useState(identity);
  const [baseline, setBaseline] = useState<Snapshot | null>(null);
  const [draft, setDraft] = useState<ResolvedNotificationPreferences | null>(
    null,
  );
  const [inherit, setInherit] = useState(false);
  const [loading, setLoading] = useState(userId !== undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [reload, setReload] = useState(0);
  const request = useRef<AbortController | null>(null);
  if (owner !== identity) {
    setOwner(identity);
    setBaseline(null);
    setDraft(null);
    setInherit(false);
    setLoading(userId !== undefined);
    setBusy(false);
    setError("");
    setSaved(false);
  }
  const dirty =
    !!baseline &&
    !!draft &&
    (inherit !== baseline.inherit ||
      (!inherit && comparable(draft) !== comparable(baseline.resolved)));
  const guard = useUnsavedChanges(dirty);
  const current = (controller: AbortController) => {
    const state = useAuthStore.getState();
    return (
      !controller.signal.aborted &&
      userId !== undefined &&
      state.user?.id === userId &&
      state.sessionVersion === sessionVersion
    );
  };
  useEffect(() => {
    const controller = new AbortController();
    const preferencesRevision =
      useNotificationPreferencesStore.getState().revision;
    request.current = controller;
    if (userId === undefined) {
      return () => controller.abort();
    }
    const owned = () => {
      const state = useAuthStore.getState();
      return (
        !controller.signal.aborted &&
        state.user?.id === userId &&
        state.sessionVersion === sessionVersion
      );
    };
    const load = serviceId
      ? Promise.all([
          getServiceNotificationPreferences(serviceId, controller.signal),
          getNotificationPreferences(controller.signal),
        ]).then(([value, account]): Snapshot => ({
          resolved: value.resolved,
          version: value.version,
          inherit: value.inherit,
          account,
        }))
      : (administrative
          ? getNotificationPreferences(controller.signal, true)
          : getNotificationPreferences(controller.signal)
        ).then((value): Snapshot => ({
          resolved: value,
          version: value.version,
          inherit: false,
        }));
    void load
      .then((value) => {
        if (!owned()) return;
        setBaseline(value);
        setDraft(value.resolved);
        setInherit(value.inherit);
        setError("");
        setSaved(false);
        if (
          !serviceId &&
          useNotificationPreferencesStore.getState().revision ===
            preferencesRevision
        )
          publishNotificationPreferences(
            `${userId}:${sessionVersion}`,
            value.resolved,
            false,
            administrative,
          );
      })
      .catch(() => {
        if (owned()) setError("loadFailed");
      })
      .finally(() => {
        if (request.current === controller) request.current = null;
        if (owned()) setLoading(false);
      });
    return () => {
      controller.abort();
      request.current?.abort();
      request.current = null;
    };
  }, [userId, sessionVersion, serviceId, reload, administrative]);

  const discard = () => {
    if (!baseline || busy) return;
    setDraft(baseline.resolved);
    setInherit(baseline.inherit);
    setError("");
    setSaved(false);
  };
  const update = (next: ResolvedNotificationPreferences) => {
    if (!busy && !loading) {
      setDraft(next);
      setSaved(false);
      setError("");
    }
  };
  const save = async () => {
    if (!draft || !baseline || !dirty || busy || loading || request.current)
      return;
    const controller = new AbortController();
    if (!current(controller)) return;
    request.current = controller;
    setBusy(true);
    setError("");
    setSaved(false);
    const patch = {
      showSuccess: draft.showSuccess,
      categories: draft.categories,
      channels: draft.channels,
      severities: draft.severities,
      hideContent: draft.hideContent,
      hideServiceName: draft.hideServiceName,
      hideTechnicalDetails: draft.hideTechnicalDetails,
      categoryOverrides: draft.categoryOverrides,
      sound: draft.sound,
      quietHours: draft.quietHours,
      expectedVersion: baseline.version,
    };
    try {
      const value: Snapshot = serviceId
        ? await saveServiceNotificationPreferences(
            serviceId,
            inherit
              ? { inherit: true, expectedVersion: baseline.version }
              : { ...patch, inherit: false },
            controller.signal,
          ).then((result) => ({
            resolved: result.resolved,
            version: result.version,
            inherit: result.inherit,
          }))
        : await (
            administrative
              ? saveNotificationPreferences(patch, controller.signal, true)
              : saveNotificationPreferences(patch, controller.signal)
          ).then((result) => ({
            resolved: result,
            version: result.version,
            inherit: false,
          }));
      if (!current(controller)) return;
      setBaseline({ ...value, account: baseline.account });
      setDraft(value.resolved);
      setInherit(value.inherit);
      setSaved(true);
      guard.markSaved();
      if (!serviceId)
        publishNotificationPreferences(
          `${userId}:${sessionVersion}`,
          value.resolved,
          true,
          administrative,
        );
      else
        useNotificationPreferencesStore.setState((state) => ({
          revision: state.revision + 1,
        }));
    } catch (reason) {
      if (current(controller))
        setError(
          isAxiosError(reason) && reason.response?.status === 409
            ? "conflict"
            : "saveFailed",
        );
    } finally {
      if (request.current === controller) request.current = null;
      if (current(controller)) setBusy(false);
    }
  };
  return {
    draft: inherit ? (baseline?.account ?? draft) : draft,
    inherit,
    loading,
    busy,
    error,
    saved,
    dirty,
    update,
    save,
    discard,
    setInherit: (value: boolean) => {
      if (!busy && !loading) {
        setInherit(value);
        setSaved(false);
        setError("");
      }
    },
    reload: () => {
      if (!busy) {
        guard.markSaved();
        setLoading(true);
        setReload((value) => value + 1);
      }
    },
  };
}
