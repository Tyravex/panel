import { describe, expect, it } from "vitest";
import { DEFAULT_PANEL_BRANDING } from "@shared/types";
import { mergeBrandingDraft, type BrandingDraft } from "../brandingDraftMerge";

const base = DEFAULT_PANEL_BRANDING;
const draft = (): BrandingDraft => ({
  name: base.panelName,
  shortName: base.shortName ?? "",
  backgroundDim: base.loginBackgroundDim,
  footerLinks: base.footerLinks,
  images: { logo: undefined, icon: undefined, background: undefined },
});
describe("branding three-way draft merge", () => {
  it("keeps local edits and adopts untouched remote fields", () => {
    const local = { ...draft(), name: "My draft" };
    const remote = { ...base, shortName: "Remote", loginBackgroundDim: 40 };
    expect(mergeBrandingDraft(base, remote, local)).toMatchObject({
      conflicts: [],
      draft: { name: "My draft", shortName: "Remote", backgroundDim: 40 },
    });
  });
  it("identifies overlapping changes and respects reviewed choices", () => {
    const local = { ...draft(), name: "Local" };
    const remote = { ...base, panelName: "Remote" };
    expect(mergeBrandingDraft(base, remote, local).conflicts).toEqual(["name"]);
    expect(
      mergeBrandingDraft(base, remote, local, { name: "remote" }).draft.name,
    ).toBe("Remote");
    expect(
      mergeBrandingDraft(base, remote, local, { name: "local" }).draft.name,
    ).toBe("Local");
  });
  it("preserves file objects without serializing them and accepts a remote replacement", () => {
    const file = new File(["local"], "logo.png");
    const local = draft();
    local.images.logo = file;
    const remote = { ...base, logoHash: "a".repeat(64) };
    expect(mergeBrandingDraft(base, remote, local).conflicts).toEqual(["logo"]);
    expect(
      mergeBrandingDraft(base, remote, local, { logo: "local" }).draft.images
        .logo,
    ).toBe(file);
    expect(
      mergeBrandingDraft(base, remote, local, { logo: "remote" }).draft.images
        .logo,
    ).toBeUndefined();
  });
  it("does not treat clearing an already-default image as a local override", () => {
    const local = draft();
    local.images.logo = null;
    expect(
      mergeBrandingDraft(base, { ...base, logoHash: "a".repeat(64) }, local)
        .draft.images.logo,
    ).toBeUndefined();
  });
  it("requires review before undoing another administrator's replacement", () => {
    const before = { ...base, iconHash: "a".repeat(64) };
    const local = draft();
    local.images.icon = null;
    expect(
      mergeBrandingDraft(before, { ...before, iconHash: "b".repeat(64) }, local)
        .conflicts,
    ).toEqual(["icon"]);
  });
});
