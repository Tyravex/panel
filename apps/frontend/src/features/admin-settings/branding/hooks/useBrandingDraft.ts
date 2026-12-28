import { useAuthStore } from "@/shared/session/model/auth.store";
import {
  DEFAULT_PANEL_NAME,
  PANEL_BRANDING_UPLOAD_LIMIT,
  type PanelBranding,
  type PanelBrandingAssetKind,
  type PanelFooterLink,
} from "@shared/types";
import { useState } from "react";
import {
  mergeBrandingDraft,
  type BrandingConflictChoices,
} from "../lib/brandingDraftMerge";

type ImageChoice = File | null | undefined;
export const blankChoices = (): Record<
  PanelBrandingAssetKind,
  ImageChoice
> => ({
  logo: undefined,
  icon: undefined,
  background: undefined,
});

// Draft state and conflict resolution stay local; only the persistence hook can issue API writes.
export function useBrandingDraft({
  busy,
  setError,
  setSaved,
}: {
  busy: boolean;
  setError: (key: string) => void;
  setSaved: (saved: boolean) => void;
}) {
  const userId = useAuthStore((state) => state.user?.id);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const identity = `${userId ?? "guest"}:${sessionVersion}`;
  const [draftIdentity, setDraftIdentity] = useState(identity);
  const [remote, setRemote] = useState<PanelBranding | null>(null);
  const [rebased, setRebased] = useState(false);
  const [baseline, setBaseline] = useState<PanelBranding | null>(null);
  const [name, setName] = useState(DEFAULT_PANEL_NAME);
  const [shortName, setShortName] = useState("");
  const [backgroundDim, setBackgroundDim] = useState(65);
  const [footerLinks, setFooterLinks] = useState<PanelFooterLink[]>([]);
  const [images, setImages] = useState(blankChoices);

  // Reset before commit so switching accounts never displays the previous administrator's draft.
  if (draftIdentity !== identity) {
    setDraftIdentity(identity);
    setBaseline(null);
    setName(DEFAULT_PANEL_NAME);
    setShortName("");
    setBackgroundDim(65);
    setFooterLinks([]);
    setImages(blankChoices());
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

  return {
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
  };
}
