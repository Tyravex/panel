import type {
  PanelBranding,
  PanelBrandingAssetKind,
  PanelFooterLink,
} from "@shared/types";

export type BrandingImageChoice = File | null | undefined;
export interface BrandingDraft {
  name: string;
  shortName: string;
  backgroundDim: number;
  footerLinks: PanelFooterLink[];
  images: Record<PanelBrandingAssetKind, BrandingImageChoice>;
}
export const brandingDraftFields = [
  "name",
  "shortName",
  "backgroundDim",
  "footerLinks",
  "logo",
  "icon",
  "background",
] as const;
export type BrandingDraftField = (typeof brandingDraftFields)[number];
export type BrandingConflictChoices = Partial<
  Record<BrandingDraftField, "local" | "remote">
>;
const same = (left: unknown, right: unknown) =>
  JSON.stringify(left) === JSON.stringify(right);
const assetKey = {
  logo: "logoHash",
  icon: "iconHash",
  background: "loginBackgroundHash",
} as const;

/** Three-way merge: untouched fields follow the server; overlapping edits require review. */
export function mergeBrandingDraft(
  base: PanelBranding,
  remote: PanelBranding,
  draft: BrandingDraft,
  choices: BrandingConflictChoices = {},
) {
  const result: BrandingDraft = { ...draft, images: { ...draft.images } };
  const conflicts: BrandingDraftField[] = [];
  const values = {
    name: "panelName",
    shortName: "shortName",
    backgroundDim: "loginBackgroundDim",
    footerLinks: "footerLinks",
  } as const;
  for (const field of Object.keys(values) as (keyof typeof values)[]) {
    const key = values[field];
    const before = field === "shortName" ? (base[key] ?? "") : base[key];
    const after = field === "shortName" ? (remote[key] ?? "") : remote[key];
    const localChanged = !same(draft[field], before);
    const remoteChanged = !same(before, after);
    if (localChanged && remoteChanged && !same(draft[field], after))
      conflicts.push(field);
    if (!localChanged || choices[field] === "remote")
      Object.assign(result, { [field]: after });
  }
  for (const kind of ["logo", "icon", "background"] as const) {
    const local = draft.images[kind];
    const before = base[assetKey[kind]];
    const after = remote[assetKey[kind]];
    const localChanged =
      local instanceof File || (local === null && before !== null);
    if (localChanged && before !== after && !(local === null && after === null))
      conflicts.push(kind);
    if (!localChanged || choices[kind] === "remote")
      result.images[kind] = undefined;
  }
  return { draft: result, conflicts };
}
