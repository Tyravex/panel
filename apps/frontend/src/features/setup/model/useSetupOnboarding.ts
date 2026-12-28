import axios from "axios";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { SetupOnboardingCatalogItem, SetupOnboardingItemInput, SetupPreferences } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { onboardingApi } from "../api/onboarding.api";
export function useSetupOnboarding(sessionKey: string) {
    const key = ["setup-onboarding", sessionKey];
    const [draft, setDraft] = useState<SetupPreferences | null>(null);
    const state = useQuery({ queryKey: key, queryFn: ({ signal }) => onboardingApi.state(signal), retry: false, gcTime: 0, refetchOnWindowFocus: false });
    const catalog = useQuery({ queryKey: [...key, "catalog"], queryFn: ({ signal }) => onboardingApi.catalog(signal), retry: false, gcTime: 0, enabled: state.isSuccess && (draft?.officialAddons ?? state.data?.preferences.officialAddons) === true, refetchOnWindowFocus: false });
    const [busy, setBusy] = useState(false), [error, setError] = useState(false), [saved, setSaved] = useState(false);
    const [uncertain, setUncertain] = useState<string[]>([]);
    const preferences = draft ?? state.data?.preferences;
    const isCurrent = () => { const current = useAuthStore.getState(); return `${current.user?.id}:${current.sessionVersion}` === sessionKey; };
    const refresh = async () => { await Promise.all([state.refetch(), ...(preferences?.officialAddons ? [catalog.refetch()] : [])]); };
    const change = (patch: Partial<SetupPreferences>) => { if (preferences) {
        setDraft({ ...preferences, ...patch });
        setSaved(false);
    } };
    const save = async () => {
        if (busy || !preferences || !isCurrent())
            return;
        setBusy(true);
        setError(false);
        setSaved(false);
        try {
            await onboardingApi.preferences(preferences);
            if (!isCurrent())
                return;
            await state.refetch();
            setDraft(null);
            setSaved(true);
        }
        catch {
            if (isCurrent())
                setError(true);
        }
        finally {
            if (isCurrent())
                setBusy(false);
        }
    };
    const install = async (item: SetupOnboardingCatalogItem) => {
        if (busy || !preferences || !isCurrent() || !["AVAILABLE", "DISABLED"].includes(item.state))
            return;
        const previous = state.data?.items.slice().reverse().find(entry => entry.kind === item.kind && entry.id === item.id);
        if ((previous && (["RUNNING", "UNKNOWN"].includes(previous.status) || (previous.status === "SUCCEEDED" && item.state !== "DISABLED"))) || (!previous && uncertain.includes(`${item.kind}:${item.id}`)))
            return;
        const input: SetupOnboardingItemInput = { kind: item.kind, id: item.id, version: item.version, sha256: item.sha256, requestId: crypto.randomUUID() };
        setBusy(true);
        setError(false);
        let requested = false;
        try {
            const field = item.kind === "plugin" ? "plugins" : "eggs";
            await onboardingApi.preferences({ ...preferences, [field]: [...new Set([...preferences[field], item.id])] });
            if (!isCurrent())
                return;
            requested = true;
            await onboardingApi.item(input);
        }
        catch (cause) {
            if (isCurrent()) {
                setError(true);
                if (requested && (!axios.isAxiosError(cause) || !cause.response || cause.response.status >= 500))
                    setUncertain(current => [...current, `${item.kind}:${item.id}`]);
            }
        }
        finally {
            if (isCurrent()) {
                // Reconcile an uncertain mutation through persisted outcomes, without replaying it.
                await refresh();
                setDraft(null);
                setBusy(false);
            }
        }
    };
    const finish = async () => {
        if (busy || !isCurrent())
            return;
        setBusy(true);
        setError(false);
        try {
            if (preferences)
                await onboardingApi.preferences(preferences);
            if (!isCurrent())
                return;
            await onboardingApi.complete();
            if (isCurrent())
                await state.refetch();
        }
        catch {
            if (isCurrent())
                setError(true);
        }
        finally {
            if (isCurrent())
                setBusy(false);
        }
    };
    return { state, catalog, preferences, busy, error, saved, change, save, install, finish, refresh, uncertain };
}
