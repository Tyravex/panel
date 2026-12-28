// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PluginRecord } from "@/features/plugins/api/pluginsApi";
import { AdminPluginsPage } from "../AdminPluginsPage";
import { AdminPluginDetailsPage } from "../AdminPluginDetailsPage";

const state = vi.hoisted(() => ({
  language: "pl",
  plugins: [] as PluginRecord[],
  details: null as PluginRecord | null,
  detailsError: null as "not-found" | "request" | null,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { count?: number }) =>
      options?.count === undefined ? key : `${key}:${options.count}`,
    i18n: {
      get language() {
        return state.language;
      },
      get resolvedLanguage() {
        return state.language;
      },
    },
  }),
}));
vi.mock("react-router-dom", async (load) => ({
  ...(await load<typeof import("react-router-dom")>()),
  useParams: () => ({ id: state.details?.id ?? "tyravex.user-last-seen" }),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (value: unknown) => unknown) =>
    select({ user: { id: 1, permissions: ["plugin:read"] } }),
}));
vi.mock("@/shared/store/user", () => ({
  useUser: (select: (value: unknown) => unknown) =>
    select({ syncActiveLanguage: vi.fn() }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useQuery: () => ({ isSuccess: false, data: undefined }),
}));
vi.mock("@/features/plugins/hooks/usePlugins", () => ({
  usePlugins: () => ({
    plugins: state.plugins,
    loading: false,
    error: false,
    refresh: vi.fn(),
  }),
}));
vi.mock("@/features/plugins/hooks/usePluginDetails", () => ({
  usePluginDetails: () => ({
    plugin: state.details,
    loading: false,
    error: state.detailsError,
    refresh: vi.fn(),
  }),
}));
vi.mock("@/features/plugins/updates/usePluginUpdated", () => ({
  usePluginUpdated: () => vi.fn(),
}));
vi.mock("@/features/plugins/updates/PluginUpdateAction", () => ({
  PluginUpdateAction: () => null,
}));
vi.mock("@/features/plugins/updates/catalog/PluginCatalogCheck", () => ({
  PluginCatalogCheck: () => null,
  PluginCatalogSummary: () => null,
  PluginCatalogBadge: () => null,
}));
vi.mock(
  "@/plugins/support-center/runtime/components/SupportPluginCard",
  () => ({
    SupportPluginCard: () => <div data-testid="separate-native-install-card" />,
  }),
);
vi.mock(
  "@/plugins/user-last-seen/runtime/components/UserLastSeenPluginCard",
  () => ({
    UserLastSeenPluginCard: () => (
      <div data-testid="separate-native-install-card" />
    ),
  }),
);
vi.mock("@/features/plugins/native/NativePluginControls", () => ({
  NativePluginControls: () => <div data-testid="installed-native-controls" />,
}));

const record = (
  id: string,
  type: PluginRecord["type"],
  version: string,
): PluginRecord => ({
  id,
  type,
  version,
  status: "INSTALLED",
  sourceRepository: null,
  installedAt: "2026-12-05T10:00:00Z",
  updatedAt: "2026-12-05T10:00:00Z",
});
const german: PluginRecord = {
  ...record("tyravex.language.german", "LANGUAGE", "1.2.1"),
  name: "German language",
  description: "Adds German translations to the Tyravex interface.",
  presentation: {
    defaultLanguage: "en",
    locales: {
      en: {
        name: "German language",
        description: "Adds German translations to the Tyravex interface.",
      },
      pl: {
        name: "Język niemiecki",
        description: "Dodaje niemieckie tłumaczenia interfejsu Tyravex.",
      },
      de: {
        name: "Deutsche Sprache",
        description:
          "Ergänzt die Tyravex-Oberfläche um deutsche Übersetzungen.",
      },
    },
  },
};
const lastSeen: PluginRecord = {
  ...record("tyravex.user-last-seen", "INTEGRATION", "0.1.0"),
  presentation: {
    defaultLanguage: "en",
    locales: {
      en: {
        name: "Last login",
        description: "Successful user authentication history.",
      },
      pl: {
        name: "Ostatnie logowanie",
        description: "Historia udanego logowania użytkowników.",
      },
    },
  },
};

beforeEach(() => {
  state.language = "pl";
  state.plugins = [german, lastSeen];
  state.details = german;
  state.detailsError = null;
});
afterEach(cleanup);

describe("installed plugin inventory presentation", () => {
  it("counts and filters the same installed dataset without separate installation cards", () => {
    render(
      <MemoryRouter>
        <AdminPluginsPage />
      </MemoryRouter>,
    );
    expect(screen.queryByTestId("separate-native-install-card")).toBeNull();
    expect(screen.getByRole("link", { name: "Język niemiecki" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Ostatnie logowanie" }),
    ).toBeTruthy();
    const stats = screen.getByRole("region", {
      name: "adminPlugins.stats.navigationLabel",
    });
    const total = within(stats).getByText(
      "adminPlugins.stats.total",
    ).parentElement!;
    expect(within(total).getByText("2")).toBeTruthy();
    const integrations = screen.getByRole("button", {
      name: /adminPlugins.types.INTEGRATION/,
    });
    expect(within(integrations).getByText("1")).toBeTruthy();
    fireEvent.click(integrations);
    expect(screen.queryByRole("link", { name: "Język niemiecki" })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Ostatnie logowanie" }),
    ).toBeTruthy();
  });

  it("does not present a bundled but uninstalled integration as an installed plugin", () => {
    state.plugins = [german];
    render(
      <MemoryRouter>
        <AdminPluginsPage />
      </MemoryRouter>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /adminPlugins.types.INTEGRATION/ }),
    );
    expect(screen.getByText("adminPlugins.emptyTitle")).toBeTruthy();
    expect(screen.queryByText("Ostatnie logowanie")).toBeNull();
    expect(screen.queryByTestId("separate-native-install-card")).toBeNull();
  });
});

describe("plugin detail headings", () => {
  it("uses metadata supplied by an unknown plugin rather than requiring a panel catalog entry", () => {
    state.details = {
      ...record("community.custom-tool", "OTHER", "1.0.0"),
      name: "Custom Tool",
      description: "English text owned by the plugin.",
    };
    render(
      <MemoryRouter>
        <AdminPluginDetailsPage />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Custom Tool" }),
    ).toBeTruthy();
    expect(screen.getByText("English text owned by the plugin.")).toBeTruthy();
  });
  it("keeps native management in installed details rather than a separate installation card", () => {
    state.details = lastSeen;
    render(
      <MemoryRouter>
        <AdminPluginDetailsPage />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Ostatnie logowanie" }),
    ).toBeTruthy();
    expect(screen.getByTestId("installed-native-controls")).toBeTruthy();
    expect(screen.queryByTestId("separate-native-install-card")).toBeNull();
  });

  it("does not offer native management from a missing installed record", () => {
    state.details = null;
    state.detailsError = "not-found";
    render(
      <MemoryRouter>
        <AdminPluginDetailsPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByTestId("installed-native-controls")).toBeNull();
    expect(screen.queryByTestId("separate-native-install-card")).toBeNull();
  });

  it.each([
    [
      "pl",
      "Język niemiecki",
      "Dodaje niemieckie tłumaczenia interfejsu Tyravex.",
    ],
    [
      "en",
      "German language",
      "Adds German translations to the Tyravex interface.",
    ],
    [
      "de",
      "Deutsche Sprache",
      "Ergänzt die Tyravex-Oberfläche um deutsche Übersetzungen.",
    ],
  ])(
    "localizes the name and description in %s while retaining technical details",
    (language, name, description) => {
      state.language = language;
      render(
        <MemoryRouter>
          <AdminPluginDetailsPage />
        </MemoryRouter>,
      );
      expect(screen.getByRole("heading", { level: 1, name })).toBeTruthy();
      expect(screen.getByText(description)).toBeTruthy();
      expect(screen.getByText(german.id)).toBeTruthy();
      expect(screen.getByText("adminPlugins.types.LANGUAGE")).toBeTruthy();
      expect(screen.getByText("1.2.1")).toBeTruthy();
      expect(screen.queryByTestId("separate-native-install-card")).toBeNull();
    },
  );
});
