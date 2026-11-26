import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import {
  DEFAULT_PANEL_NAME,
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
  return "error";
}

export function useBrandingSettings(onDirtyChange?: (dirty: boolean) => void) {
  const queryClient = useQueryClient();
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
  const dirty =
    !!baseline &&
    (name !== baseline.panelName ||
      shortName !== (baseline.shortName ?? "") ||
      backgroundDim !== (baseline.loginBackgroundDim ?? 65) ||
      JSON.stringify(footerLinks) !==
        JSON.stringify(baseline.footerLinks ?? []) ||
      images.background !== undefined ||
      images.logo !== undefined ||
      images.icon !== undefined);

  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    const controller = new AbortController();
    void brandingSettingsApi
      .get(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) {
          setBaseline(value);
          setName(value.panelName);
          setShortName(value.shortName ?? "");
          setBackgroundDim(value.loginBackgroundDim ?? 65);
          setFooterLinks(value.footerLinks ?? []);
        }
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(errorKey(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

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
  };
  const save = async () => {
    if (!baseline || busy || !dirty) return;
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
    setError("");
    setSaved(false);
    try {
      const logoHash =
        images.logo instanceof File
          ? await brandingSettingsApi.upload("logo", images.logo)
          : images.logo === null
            ? null
            : baseline.logoHash;
      const iconHash =
        images.icon instanceof File
          ? await brandingSettingsApi.upload("icon", images.icon)
          : images.icon === null
            ? null
            : baseline.iconHash;
      const loginBackgroundHash =
        images.background instanceof File
          ? await brandingSettingsApi.upload("background", images.background)
          : images.background === null
            ? null
            : (baseline.loginBackgroundHash ?? null);
      const value = await brandingSettingsApi.save({
        shortName: shortName.trim() || null,
        loginBackgroundHash,
        loginBackgroundDim: backgroundDim,
        footerLinks: links,
        panelName: name,
        logoHash,
        iconHash,
        expectedUpdatedAt: baseline.updatedAt,
      });
      setBaseline(value);
      setName(value.panelName);
      setShortName(value.shortName ?? "");
      setBackgroundDim(value.loginBackgroundDim ?? 65);
      setFooterLinks(value.footerLinks ?? []);
      setImages(blankChoices());
      setSaved(true);
      await queryClient.cancelQueries({ queryKey: PANEL_BRANDING_QUERY_KEY });
      queryClient.setQueryData(PANEL_BRANDING_QUERY_KEY, value);
    } catch (reason) {
      setError(errorKey(reason));
    } finally {
      setBusy(false);
    }
  };

  return {
    baseline,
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
    save,
    discard,
  };
}
