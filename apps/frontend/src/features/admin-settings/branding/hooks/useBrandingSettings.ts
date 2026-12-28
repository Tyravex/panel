import { PANEL_BRANDING_QUERY_KEY } from "@/shared/branding/branding";
import { useAuthStore } from "@/shared/session/model/auth.store";
import {
  createDefaultPanelFooterLinks,
  DEFAULT_PANEL_BRANDING,
  DEFAULT_PANEL_NAME,
  normalizePanelFooterLinks,
  type PanelFooterLinkKind,
} from "@shared/types";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { brandingSettingsApi } from "../api/brandingSettings.api";
import { uploadBrandingImages } from "../api/uploadBrandingImages";
import { brandingErrorKey } from "../lib/brandingError";
import { blankChoices, useBrandingDraft } from "./useBrandingDraft";

export function useBrandingSettings(onDirtyChange?: (dirty: boolean) => void) {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const saveController = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const identity = `${userId ?? "guest"}:${sessionVersion}`;
  const [draftIdentity, setDraftIdentity] = useState(identity);
  // Reset during render so another account never receives a committed frame of the old draft.
  if (draftIdentity !== identity) {
    setDraftIdentity(identity);
    setBusy(false);
    setError("");
    setSaved(false);
    setLoading(true);
  }
  const {
    baseline,
    setBaseline,
    remote,
    setRemote,
    rebased,
    setRebased,
    name,
    setName,
    shortName,
    setShortName,
    backgroundDim,
    setBackgroundDim,
    footerLinks,
    setFooterLinks,
    images,
    setImages,
    dirty,
    selectImage,
    discard,
    conflicts,
    acceptConflict,
  } = useBrandingDraft({ busy, setError, setSaved });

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
        if (currentSession()) setError(brandingErrorKey(reason));
      })
      .finally(() => {
        if (currentSession()) setLoading(false);
      });
    return () => {
      controller.abort();
      saveController.current?.abort();
      saveController.current = null;
    };
  }, [
    userId,
    sessionVersion,
    setBaseline,
    setName,
    setShortName,
    setBackgroundDim,
    setFooterLinks,
  ]);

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
        setError(brandingErrorKey(reason));
    } finally {
      if (saveController.current === controller) {
        saveController.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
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
      const assets = await uploadBrandingImages(
        baseline,
        images,
        controller.signal,
        currentSession,
      );
      if (!assets) return;
      const { logoHash, iconHash, loginBackgroundHash } = assets;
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
      if (currentSession()) setError(brandingErrorKey(reason));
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
      if (currentSession()) setError(brandingErrorKey(reason));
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
