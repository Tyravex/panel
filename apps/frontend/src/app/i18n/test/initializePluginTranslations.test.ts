import { beforeEach, expect, it, vi } from "vitest";

const { instance, registerManagement, registerPlugin, plugin } = vi.hoisted(
  () => ({
    instance: {},
    registerManagement: vi.fn(),
    registerPlugin: vi.fn(),
    plugin: {
      manifest: { id: "example.plugin" },
      translations: { en: { title: "Example" } },
    },
  }),
);
vi.mock("@/shared/i18n", () => ({ default: instance }));
vi.mock("@/features/plugins/i18n/pluginManagement", () => ({
  registerPluginManagementResources: registerManagement,
}));
vi.mock("@/features/plugins/sdk/registry", () => ({
  getFrontendPlugins: () => [plugin],
}));
vi.mock("@/shared/i18n/plugins/functionalPluginResources", () => ({
  registerFunctionalPluginResources: registerPlugin,
}));

import { initializePluginTranslations } from "../initializePluginTranslations";

beforeEach(() => vi.clearAllMocks());

it("registers management and bundled plugin resources on the shared i18n instance", () => {
  initializePluginTranslations();
  expect(registerManagement).toHaveBeenCalledExactlyOnceWith(instance);
  expect(registerPlugin).toHaveBeenCalledExactlyOnceWith(
    instance,
    plugin.manifest,
    plugin.translations,
  );
});
