import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import {
  DEFAULT_PANEL_NAME,
  DEFAULT_PANEL_BRANDING,
  PANEL_BRANDING_UPLOAD_LIMIT,
  type PanelBranding,
  type PanelBrandingAssetKind,
  type PanelFooterLink,
  type PanelFooterLinkKind,
  normalizePanelFooterLinks,
  createDefaultPanelFooterLinks,
} from "@shared/types";
import { PANEL_BRANDING_QUERY_KEY } from "@/shared/branding/branding";
import { brandingSettingsApi } from "../api/brandingSettings.api";
import { useAuthStore } from "@/app/store/auth.store";
import {
  mergeBrandingDraft,
  type BrandingConflictChoices,
} from "../lib/brandingDraftMerge";

type ImageChoice = File | null | undefined;
const blankChoices = (): Record<PanelBrandingAssetKind, ImageChoice> => ({
  logo: undefined,
  icon: undefined,
  background: undefined,
});

function errorKey(error: unknown): string {
  const code = isAxiosError(error) ? error.response?.data?.message : undefined;
  if (code === "BRANDING_MIGRATION_REQUIRED") return "migrationRequired";
  if (code === "BRANDING_SETTINGS_CHANGED") return "conflict";
  if (code === "INVALID_BRANDING_IMAGE") return "invalidImage";
  if (code === "INVALID_PANEL_NAME") return "invalidName";
  if (code === "INVALID_SHORT_NAME") return "invalidShortName";
  if (code === "INVALID_BRANDING_LINKS") return "invalidLinks";
  if (code === "BRANDING_ASSET_NOT_FOUND") return "history.assetMissing";
  if (code === "BRANDING_STORAGE_QUOTA_EXCEEDED")
    return "storage.quotaExceeded";
  return "error";
}

export function useBrandingSettings(onDirtyChange?: (dirty: boolean) => void) {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const saveController = useRef<AbortController | null>(null);
  const [remote, setRemote] = useState<PanelBranding | null>(null);
  const [rebased, setRebased] = useState(false);
  const [baseline, setBaseline] = useState<PanelBranding | null>(null);
  const [name, setName] = useState(DEFAULT_PANEL_NAME);
  const [shortName, setShortName] = useState("");
  const [backgroundDim, setBackgroundDim] = useState(65);
  const [footerLinks, setFooterLinks] = useState<PanelFooterLink[]>([]);
  const [images, setImages] = useState(blankChoices);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const identity = `${userId ?? "guest"}:${sessionVersion}`;
  const [draftIdentity, setDraftIdentity] = useState(identity);
  // Reset during render so another account never receives a committed frame of the old draft.
  if (draftIdentity !== identity) {
    setDraftIdentity(identity);
    setBaseline(null);
    setName(DEFAULT_PANEL_NAME);
    setShortName("");
    setBackgroundDim(65);
    setFooterLinks([]);
    setImages(blankChoices());
    setBusy(false);
    setError("");
    setSaved(false);
    setLoading(true);
    setRemote(null);
    setRebased(false);
  }
  const dirty =
    !!baseline &&
    (name !== baseline.panelName ||
      shortName !== (baseline.shortName ?? "") ||
      backgroundDim !== (baseline.loginBackgroundDim ?? 65) ||
      JSON.stringify(footerLinks) !==
        JSON.stringify(baseline.footerLinks ?? []) ||
      images.background instanceof File ||
      (images.background === null && baseline.loginBackgroundHash != null) ||
      images.logo instanceof File ||
      (images.logo === null && baseline.logoHash != null) ||
      images.icon instanceof File ||
      (images.icon === null && baseline.iconHash != null));

  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    const controller = new AbortController();
    const currentSession = () => {
      const state = useAuthStore.getState();
      return (
        !controller.signal.aborted &&
        state.user?.id === userId &&
        state.sessionVersion === sessionVersion
      );
    };
    void brandingSettingsApi
      .get(controller.signal)
      .then((value) => {
        if (currentSession()) {
          setBaseline(value);
          setName(value.panelName);
          setShortName(value.shortName ?? "");
          setBackgroundDim(value.loginBackgroundDim ?? 65);
          setFooterLinks(value.footerLinks ?? []);
        }
      })
      .catch((reason: unknown) => {
        if (currentSession()) setError(errorKey(reason));
      })
      .finally(() => {
        if (currentSession()) setLoading(false);
      });
    return () => {
      controller.abort();
      saveController.current?.abort();
      saveController.current = null;
    };
  }, [userId, sessionVersion]);

  const selectImage = (kind: PanelBrandingAssetKind, file: ImageChoice) => {
    setSaved(false);
    setError("");
    if (
      file &&
      (!["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
        !file.size ||
        file.size > PANEL_BRANDING_UPLOAD_LIMIT)
    ) {
      setError("invalidImage");
      return;
    }
    setImages((value) => ({ ...value, [kind]: file }));
  };
  const discard = () => {
    setName(baseline?.panelName ?? DEFAULT_PANEL_NAME);
    setShortName(baseline?.shortName ?? "");
    setBackgroundDim(baseline?.loginBackgroundDim ?? 65);
    setFooterLinks(baseline?.footerLinks ?? []);
    setImages(blankChoices());
    setError("");
    setSaved(false);
    setRemote(null);
    setRebased(false);
  };
  const currentDraft = { name, shortName, backgroundDim, footerLinks, images };
  const conflicts =
    baseline && remote
      ? mergeBrandingDraft(baseline, remote, currentDraft).conflicts
      : [];
  const reloadConflict = async () => {
    if (busy || saveController.current) return;
    const controller = new AbortController();
    saveController.current = controller;
    setBusy(true);
    try {
      const value = await brandingSettingsApi.get(controller.signal);
      const state = useAuthStore.getState();
      if (
        !controller.signal.aborted &&
        state.user?.id === userId &&
        state.sessionVersion === sessionVersion
      ) {
        // Fetching a new token does not authorize overwriting another administrator's work.
        setRemote(value);
        setError("conflict");
      }
    } catch (reason) {
      const state = useAuthStore.getState();
      if (
        !controller.signal.aborted &&
        state.user?.id === userId &&
        state.sessionVersion === sessionVersion
      )
        setError(errorKey(reason));
    } finally {
      if (saveController.current === controller) {
        saveController.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  };
  const acceptConflict = (choices: BrandingConflictChoices) => {
    const state = useAuthStore.getState();
    if (
      !baseline ||
      !remote ||
      busy ||
      state.user?.id !== userId ||
      state.sessionVersion !== sessionVersion ||
      !state.user?.permissions?.includes("settings:manage") ||
      conflicts.some((field) => !choices[field])
    )
      return;
    const merged = mergeBrandingDraft(
      baseline,
      remote,
      currentDraft,
      choices,
    ).draft;
    setBaseline(remote);
    setName(merged.name);
    setShortName(merged.shortName);
    setBackgroundDim(merged.backgroundDim);
    setFooterLinks(merged.footerLinks);
    setImages(merged.images);
    setRemote(null);
    setError("");
    setRebased(true);
  };
  const save = async () => {
    const controller = new AbortController();
    const currentSession = () => {
      const state = useAuthStore.getState();
      return (
        !controller.signal.aborted &&
        state.user?.id === userId &&
        state.sessionVersion === sessionVersion &&
        !!state.user?.permissions?.includes("settings:manage")
      );
    };
    if (
      !baseline ||
      busy ||
      saveController.current ||
      !dirty ||
      !!remote ||
      !currentSession()
    )
      return;
    if (
      !name.trim() ||
      name.trim().length > 60 ||
      /[\p{Cc}\p{Cf}<>]/u.test(name)
    ) {
      setError("invalidName");
      return;
    }
    if (shortName.trim().length > 24 || /[\p{Cc}\p{Cf}<>]/u.test(shortName)) {
      setError("invalidShortName");
      return;
    }
    const links = normalizePanelFooterLinks(footerLinks);
    if (!links) {
      setError("invalidLinks");
      return;
    }
    setBusy(true);
    saveController.current = controller;
    setError("");
    setSaved(false);
    try {
      const logoHash =
        images.logo instanceof File
          ? await brandingSettingsApi.upload(
              "logo",
              images.logo,
              controller.signal,
            )
          : images.logo === null
            ? null
            : baseline.logoHash;
      // Each request captures current cookies, so stop before starting the next request.
      if (!currentSession()) return;
      const iconHash =
        images.icon instanceof File
          ? await brandingSettingsApi.upload(
              "icon",
              images.icon,
              controller.signal,
            )
          : images.icon === null
            ? null
            : baseline.iconHash;
      if (!currentSession()) return;
      const loginBackgroundHash =
        images.background instanceof File
          ? await brandingSettingsApi.upload(
              "background",
              images.background,
              controller.signal,
            )
          : images.background === null
            ? null
            : (baseline.loginBackgroundHash ?? null);
      if (!currentSession()) return;
      const value = await brandingSettingsApi.save(
        {
          shortName: shortName.trim() || null,
          loginBackgroundHash,
          loginBackgroundDim: backgroundDim,
          footerLinks: links,
          panelName: name,
          logoHash,
          iconHash,
          expectedUpdatedAt: baseline.updatedAt,
        },
        controller.signal,
      );
      if (!currentSession()) return;
      await queryClient.cancelQueries({ queryKey: PANEL_BRANDING_QUERY_KEY });
      if (!currentSession()) return;
      setBaseline(value);
      setName(value.panelName);
      setShortName(value.shortName ?? "");
      setBackgroundDim(value.loginBackgroundDim ?? 65);
      setFooterLinks(value.footerLinks ?? []);
      setImages(blankChoices());
      setSaved(true);
      setRemote(null);
      setRebased(false);
      queryClient.setQueryData(PANEL_BRANDING_QUERY_KEY, value);
    } catch (reason) {
      if (currentSession()) setError(errorKey(reason));
    } finally {
      if (saveController.current === controller) {
        saveController.current = null;
        const state = useAuthStore.getState();
        if (
          !controller.signal.aborted &&
          state.user?.id === userId &&
          state.sessionVersion === sessionVersion
        )
          setBusy(false);
      }
    }
  };

  const restoreRevision = async (id: string) => {
    const controller = new AbortController();
    const currentSession = () => {
      const state = useAuthStore.getState();
      return (
        !controller.signal.aborted &&
        state.user?.id === userId &&
        state.sessionVersion === sessionVersion &&
        !!state.user?.permissions?.includes("settings:manage")
      );
    };
    if (
      !baseline ||
      busy ||
      saveController.current ||
      dirty ||
      !currentSession()
    )
      return false;
    saveController.current = controller;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const value = await brandingSettingsApi.restore(
        id,
        baseline.updatedAt,
        controller.signal,
      );
      if (!currentSession()) return false;
      await queryClient.cancelQueries({ queryKey: PANEL_BRANDING_QUERY_KEY });
      if (!currentSession()) return false;
      setBaseline(value);
      setName(value.panelName);
      setShortName(value.shortName ?? "");
      setBackgroundDim(value.loginBackgroundDim);
      setFooterLinks(value.footerLinks);
      setImages(blankChoices());
      setRemote(null);
      setRebased(false);
      setSaved(true);
      queryClient.setQueryData(PANEL_BRANDING_QUERY_KEY, value);
      return true;
    } catch (reason) {
      if (currentSession()) setError(errorKey(reason));
      return false;
    } finally {
      if (saveController.current === controller) {
        saveController.current = null;
        const state = useAuthStore.getState();
        if (
          !controller.signal.aborted &&
          state.user?.id === userId &&
          state.sessionVersion === sessionVersion
        )
          setBusy(false);
      }
    }
  };

  return {
    baseline,
    remote,
    conflicts,
    rebased,
    reloadConflict,
    acceptConflict,
    name,
    setName: (value: string) => {
      setName(value);
      setSaved(false);
      setError("");
    },
    shortName,
    setShortName: (value: string) => {
      setShortName(value);
      setSaved(false);
      setError("");
    },
    backgroundDim,
    setBackgroundDim: (value: number) => {
      setBackgroundDim(value);
      setSaved(false);
      setError("");
    },
    footerLinks,
    restoreFooterLinks: () => {
      setFooterLinks(createDefaultPanelFooterLinks());
      setSaved(false);
      setError("");
    },
    setFooterLink: (kind: PanelFooterLinkKind, url: string) => {
      setFooterLinks((value) =>
        url
          ? [...value.filter((link) => link.kind !== kind), { kind, url }]
          : value.filter((link) => link.kind !== kind),
      );
      setSaved(false);
      setError("");
    },
    images,
    selectImage,
    busy,
    loading,
    error,
    saved,
    dirty,
    // Defaults fill a local draft; uploads and persistence still require an explicit save.
    restoreDefaults: () => {
      setName(DEFAULT_PANEL_NAME);
      setShortName(DEFAULT_PANEL_BRANDING.shortName ?? "");
      setBackgroundDim(DEFAULT_PANEL_BRANDING.loginBackgroundDim);
      setFooterLinks(createDefaultPanelFooterLinks());
      setImages({ logo: null, icon: null, background: null });
      setError("");
      setSaved(false);
    },
    save,
    restoreRevision,
    discard,
  };
}
