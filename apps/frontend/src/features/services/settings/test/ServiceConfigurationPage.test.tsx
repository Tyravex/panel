// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ServiceConfigurationPage } from "@/pages/services/ServiceConfigurationPage";
import { ServiceAccessContext } from "../../access/ServiceAccessContext";
const mocks = vi.hoisted(() => ({
  data: {} as Record<string, unknown>,
  configuration: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../ServiceSettingsShell", () => ({
  ServiceSettingsShell: ({
    children,
    section,
  }: {
    children: ReactNode;
    section: string;
  }) => <main data-section={section}>{children}</main>,
}));
vi.mock("../../configuration/hooks/useServiceConfiguration", () => ({
  useServiceConfiguration: (...args: unknown[]) => {
    mocks.configuration(...args);
    return { data: mocks.data, refetch: vi.fn() };
  },
}));
vi.mock("../../hooks/useActiveServiceInstallJob", () => ({
  useActiveServiceInstallJob: () => ({ data: null }),
}));
vi.mock("../../installation/hooks/useOwnerInstallationReadiness", () => ({
  useOwnerInstallationReadiness: () => ({ refetch: vi.fn() }),
}));
vi.mock("../../installation/components/OwnerInstallationReadiness", () => ({
  OwnerInstallationReadiness: () => <div>readiness</div>,
}));
vi.mock("../../description/ServiceDescriptionEditor", () => ({
  ServiceDescriptionEditor: () => <div>description</div>,
}));
vi.mock("../../presentation/ServiceLinksSettings", () => ({
  ServiceLinksSettings: () => <div>web-links</div>,
}));
vi.mock("../../configuration/components/ServiceConfigurationSummary", () => ({
  ServiceConfigurationSummary: () => <div>allocation</div>,
}));
vi.mock("@/features/artwork/ServiceArtworkPicker", () => ({
  ServiceArtworkPicker: () => <div>artwork-editor</div>,
}));
vi.mock("../../identity/BotIdentitySettings", () => ({
  BotIdentitySettings: () => <div>bot-avatar-settings</div>,
}));
vi.mock("@/features/node-network/ServiceNetworkInfo", () => ({
  ServiceNetworkInfo: () => <div>network-allocation</div>,
}));
vi.mock("@/features/domains/ServiceDomains", () => ({
  ServiceDomains: () => <div>permitted-subdomains</div>,
}));
vi.mock("../components/ServiceInstallationSetup", () => ({
  ServiceInstallationSetup: () => <div>first-installation-form</div>,
}));
vi.mock("../components/ServiceAdvancedSettings", () => ({
  ServiceAdvancedSettings: () => <div>advanced-settings</div>,
}));
let client: QueryClient;
beforeEach(() => {
  mocks.configuration.mockClear();
  client = new QueryClient();
  mocks.data = {
    id: "s1",
    name: "Bot",
    installStatus: "INSTALLED",
    category: { key: "discord_bot" },
    editable: false,
  };
});
afterEach(() => {
  cleanup();
  client.clear();
});
function open(suffix = "") {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/services/s1/configuration${suffix}`]}>
        <Routes>
          <Route
            path="/services/:id/configuration"
            element={
              <ServiceAccessContext.Provider
                value={{
                  id: "s1",
                  name: "Bot",
                  installStatus: String(mocks.data.installStatus),
                  category: { key: "discord_bot", name: "Discord" },
                }}
              >
                <ServiceConfigurationPage />
              </ServiceAccessContext.Provider>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
describe("Service settings organization", () => {
  it("shows general information and navigation cards without all editing forms", () => {
    open();
    expect(screen.getByText("description")).toBeTruthy();
    expect(screen.getByText("web-links")).toBeTruthy();
    expect(screen.queryByText("artwork-editor")).toBeNull();
    expect(screen.queryByText("network-allocation")).toBeNull();
    expect(screen.queryByText("first-installation-form")).toBeNull();
    expect(
      screen
        .getAllByRole("link", { name: "services.settings.edit" })
        .map((link) => link.getAttribute("href")),
    ).toContain("/services/s1/environment");
  });
  it("groups artwork and bot identity together while retaining the artwork anchor URL", () => {
    open("#service-artwork");
    expect(screen.getByText("artwork-editor")).toBeTruthy();
    expect(screen.getByText("bot-avatar-settings")).toBeTruthy();
    expect(mocks.configuration).not.toHaveBeenCalled();
    expect(screen.queryByText("description")).toBeNull();
  });
  it("separates assigned network information from user-editable subdomains", () => {
    open("?tab=network");
    expect(screen.getByText("network-allocation")).toBeTruthy();
    expect(screen.queryByText("permitted-subdomains")).toBeNull();
    expect(mocks.configuration).not.toHaveBeenCalled();
    expect(screen.queryByText("artwork-editor")).toBeNull();
  });
  it("opens the first-installation editor only through its explicit edit route", () => {
    mocks.data.installStatus = "DRAFT";
    mocks.data.editable = true;
    open("?edit=setup");
    expect(screen.getByText("first-installation-form")).toBeTruthy();
    expect(screen.getByText("readiness")).toBeTruthy();
    expect(mocks.configuration).toHaveBeenCalledWith("s1", "software");
  });
});
