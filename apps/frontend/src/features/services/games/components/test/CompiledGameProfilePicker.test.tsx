// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { OwnerServiceConfiguration } from "@shared/types";
import { CompiledGameProfilePicker } from "../CompiledGameProfilePicker";

const mocks = vi.hoisted(() => ({ update: vi.fn(), allowed: true }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../../../configuration/api/serviceConfigurationApi", () => ({
  serviceConfigurationApi: { update: mocks.update },
}));
vi.mock("../../../access/ServiceAccessContext", () => ({
  useServicePermission: () => mocks.allowed,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.allowed = true;
});
const config = (editable = true) =>
  ({
    id: "rust-service",
    updatedAt: "2026-12-31T10:00:00Z",
    editable,
    egg: {
      catalog: {
        gameRecipe: "rust",
        defaultProfile: "standard",
        profiles: [
          { id: "standard", name: "Standard" },
          { id: "auto-wipe", name: "Auto Wipe" },
        ],
      },
    },
    eggConfiguration: { profileId: "standard" },
  }) as unknown as OwnerServiceConfiguration;

describe("Compiled game profiles", () => {
  it("changes only the selected installation profile with optimistic concurrency", async () => {
    mocks.update.mockResolvedValue({});
    const saved = vi.fn().mockResolvedValue(undefined);
    render(
      <CompiledGameProfilePicker
        configuration={config()}
        disabled={false}
        onSaved={saved}
      />,
    );
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "auto-wipe" },
    });
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith("rust-service", {
        expectedUpdatedAt: "2026-12-31T10:00:00Z",
        profileId: "auto-wipe",
      }),
    );
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(screen.getByText("services.rust.noImplicitWipe")).toBeTruthy();
  });
  it("selects a native game profile with generic guidance instead of Rust wipe text", async () => {
    mocks.update.mockResolvedValue({});
    const value = config();
    value.id = "holdfast-service";
    value.egg!.catalog!.gameRecipe = "holdfast-naw";
    value.egg!.catalog!.defaultProfile = "nations";
    value.egg!.catalog!.profiles = [
      {
        id: "nations",
        name: "Nations At War",
        startup: { mode: "steam-game", entrypoint: "Holdfast NaW" },
      },
      {
        id: "frontlines",
        name: "Frontlines",
        startup: { mode: "steam-game", entrypoint: "Holdfast NaW" },
      },
    ];
    value.eggConfiguration!.profileId = "nations";
    render(
      <CompiledGameProfilePicker
        configuration={value}
        disabled={false}
        onSaved={vi.fn()}
      />,
    );
    expect(
      screen.getByText("services.compiledGames.profileTitle"),
    ).toBeTruthy();
    expect(screen.queryByText("services.rust.noImplicitWipe")).toBeNull();
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "frontlines" },
    });
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith("holdfast-service", {
        expectedUpdatedAt: value.updatedAt,
        profileId: "frontlines",
      }),
    );
  });
  it.each([false, true])(
    "locks changes after installation or without software access (%s)",
    (editable) => {
      mocks.allowed = !editable;
      render(
        <CompiledGameProfilePicker
          configuration={config(editable)}
          disabled={false}
          onSaved={vi.fn()}
        />,
      );
      expect((screen.getByRole("combobox") as HTMLSelectElement).disabled).toBe(
        true,
      );
      expect(mocks.update).not.toHaveBeenCalled();
    },
  );
});
