import { describe, expect, it } from "vitest";
import type { ArtworkChoice, ArtworkLibrary } from "@shared/types";
import { initialArtworkDraft, draftPreview } from "../artworkDraft";
import {
  matchesArtworkEgg,
  targetDetails,
} from "../../assignments/artworkTargets";
const choice = (overrides: Partial<ArtworkChoice>): ArtworkChoice => ({
  id: "choice",
  name: "Choice",
  targetKind: "CATEGORY",
  targetKey: "category",
  bannerAssetId: null,
  iconAssetId: null,
  isEnabled: true,
  isDefault: true,
  sortOrder: 0,
  version: 1,
  ...overrides,
});
const library: ArtworkLibrary = {
  assets: [],
  categories: [{ id: "category", name: "Game servers", key: "server" }],
  eggs: [
    {
      id: "egg",
      key: "minecraft",
      name: "Minecraft Vanilla",
      repositoryId: "official",
      repositoryName: "Official",
      version: "1.1.0",
      categoryKey: "server",
      profiles: [{ id: "paper", name: "Paper" }],
    },
  ],
  services: [
    {
      id: "service",
      name: "My Minecraft",
      categoryId: "category",
      eggId: "egg",
    },
  ],
  choices: [
    choice({ id: "category-choice", bannerAssetId: "category-banner" }),
    choice({
      id: "source",
      targetKind: "EGG_SOURCE",
      targetKey: '["official","minecraft","1.1.0"]',
      bannerAssetId: "egg-banner",
    }),
  ],
};
describe("artwork target identities and inherited preview", () => {
  it("composes a service icon with the banner from its versioned Egg", () => {
    const draft = {
      ...initialArtworkDraft(library),
      name: "Custom",
      targetKind: "SERVICE",
      referenceId: "service",
      iconAssetId: "custom-icon",
    };
    const preview = draftPreview(library, draft);
    expect(preview.effective).toMatchObject({
      bannerAssetId: "egg-banner",
      iconAssetId: "custom-icon",
    });
    expect(preview.name).toBe("My Minecraft");
    expect(preview.bannerSource?.id).toBe("source");
  });
  it("does not inherit an unrelated Egg into a category preview", () => {
    const draft = {
      ...initialArtworkDraft(library),
      targetKind: "CATEGORY",
      referenceId: "category",
      iconAssetId: "icon",
    };
    expect(draftPreview(library, draft).effective?.bannerAssetId).toBe(
      "category-banner",
    );
  });
  it("converts source profiles to an editable custom profile without confusing version and profile", () => {
    const source = choice({
      targetKind: "PROFILE_SOURCE",
      targetKey: '["official","minecraft","1.1.0","paper"]',
    });
    expect(
      initialArtworkDraft(library, undefined, undefined, source),
    ).toMatchObject({
      targetKind: "PROFILE",
      referenceId: "egg",
      profileId: "paper",
    });
    expect(targetDetails(source, library).name).toContain("Paper");
  });
  it("filters repository images by both namespace and selected Egg version", () => {
    expect(matchesArtworkEgg(library.choices[1], library, "egg")).toBe(true);
    expect(
      matchesArtworkEgg(
        choice({
          targetKind: "EGG_SOURCE",
          targetKey: '["official","minecraft","1.0.0"]',
        }),
        library,
        "egg",
      ),
    ).toBe(false);
    expect(
      matchesArtworkEgg(
        choice({ targetKind: "EGG", targetKey: '["community","minecraft"]' }),
        library,
        "egg",
      ),
    ).toBe(false);
  });
});
