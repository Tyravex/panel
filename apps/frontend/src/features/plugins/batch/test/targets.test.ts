import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  FunctionalPluginManifest,
  MarketplacePlugin,
  MarketplacePluginUpdate,
  NativePluginInventoryEntry,
  PluginRecord,
} from "@shared/types";
import { getBundledFrontendPlugin } from "../../sdk/registry";
import {
  installedPackageTargets,
  nativeBatchTargets,
  packageBatchTargets,
} from "../model/targets";

vi.mock("../../sdk/registry", () => ({ getBundledFrontendPlugin: vi.fn() }));
vi.mock("@/shared/config/panel-build", () => ({
  PANEL_BUILD: { version: "1.0.0" },
}));
const manifest: FunctionalPluginManifest = {
  schemaVersion: 1,
  id: "example.native",
  name: "English name",
  version: "2.0.0",
  runtime: "native",
  type: "integration",
  compatibility: { pluginApiVersion: 1, minimumPanelVersion: "0.0.0" },
  translations: {
    namespace: "plugin.example.native",
    defaultLanguage: "en",
    languages: ["en"],
  },
  database: { schema: "plugin_example", migrations: [] },
  permissions: [],
};
const entry: NativePluginInventoryEntry = {
  manifest,
  source: "BUNDLED",
  installed: null,
};
const pkg: MarketplacePlugin = {
  id: "example.language",
  name: "Language",
  description: "English description",
  type: "language",
  version: "2.0.0",
  downloadUrl: "https://example.com/plugin.zip",
  sha256: "a".repeat(64),
  compatibility: manifest.compatibility,
};
const installed: PluginRecord = {
  id: pkg.id,
  type: "LANGUAGE",
  version: "1.0.0",
  status: "DISABLED",
  sourceRepository: null,
  installedAt: "2026-12-26T10:00:00Z",
  updatedAt: "2026-12-26T10:00:00Z",
};
const update: MarketplacePluginUpdate = {
  pluginId: pkg.id,
  installedVersion: "1.0.0",
  availableVersion: "2.0.0",
  repositoryId: "official",
  repositoryName: "Official",
  repositoryUrl: "https://example.com/registry.json",
  isOfficial: true,
  downloadUrl: pkg.downloadUrl,
  sha256: pkg.sha256,
};
describe("batch eligibility", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getBundledFrontendPlugin).mockReturnValue({
      manifest,
      translations: {},
    });
  });
  it("includes reviewed native code only when both sides agree on the version", () => {
    const visible = new Set([manifest.id]);
    expect(
      nativeBatchTargets([entry], "en", "Official", visible, true),
    ).toHaveLength(1);
    vi.mocked(getBundledFrontendPlugin).mockReturnValue({
      manifest: { ...manifest, version: "1.0.0" },
      translations: {},
    });
    expect(
      nativeBatchTargets([entry], "en", "Official", visible, true),
    ).toEqual([]);
    expect(
      nativeBatchTargets([entry], "en", "Official", new Set(), true),
    ).toEqual([]);
  });
  it("excludes native entries blocked by the backend and ongoing operations", () => {
    const blocked: NativePluginInventoryEntry = {
      ...entry,
      compatibilityStatus: { compatible: false, code: "API_MISMATCH" },
    };
    expect(
      nativeBatchTargets(
        [blocked],
        "en",
        "Official",
        new Set([manifest.id]),
        true,
      ),
    ).toEqual([]);
    expect(
      nativeBatchTargets(
        [{ ...entry, installed: { version: "1.0.0", status: "UPDATING" } }],
        "en",
        "Official",
        new Set([manifest.id]),
        true,
      ),
    ).toEqual([]);
  });
  it("allows fresh package installations only from the official repository", () => {
    expect(
      packageBatchTargets([pkg], [], "en", {
        id: "community",
        name: "Other",
        isOfficial: false,
      }),
    ).toEqual([]);
    expect(
      packageBatchTargets([pkg], [], "en", {
        id: "official",
        name: "Official",
        isOfficial: true,
      })[0],
    ).toMatchObject({ action: "install", sha256: pkg.sha256 });
  });
  it("offers updates for disabled packages, but excludes installed versions and incompatible code", () => {
    const repo = { id: "official", name: "Official", isOfficial: true };
    expect(
      packageBatchTargets([pkg], [installed], "en", repo)[0],
    ).toMatchObject({ action: "update", installedVersion: "1.0.0" });
    expect(
      packageBatchTargets(
        [pkg],
        [{ ...installed, version: "2.0.0" }],
        "en",
        repo,
      ),
    ).toEqual([]);
    expect(
      packageBatchTargets(
        [
          {
            ...pkg,
            compatibility: {
              pluginApiVersion: 999,
              minimumPanelVersion: "0.0.0",
            },
          },
        ],
        [],
        "en",
        repo,
      ),
    ).toEqual([]);
    expect(
      packageBatchTargets([{ ...pkg, type: "integration" }], [], "en", repo),
    ).toEqual([]);
  });
  it("does not silently choose between community sources and prefers one official candidate", () => {
    const first = { ...update, repositoryId: "one", isOfficial: false };
    const second = { ...first, repositoryId: "two" };
    expect(installedPackageTargets([installed], [first, second], "en")).toEqual(
      [],
    );
    expect(
      installedPackageTargets([installed], [first, second, update], "en")[0]
        .repositoryId,
    ).toBe("official");
  });
  it("does not select a package that changes the installed plugin type", () => {
    expect(
      packageBatchTargets([{ ...pkg, type: "theme" }], [installed], "en", {
        id: "official",
        name: "Official",
        isOfficial: true,
      }),
    ).toEqual([]);
  });
});
