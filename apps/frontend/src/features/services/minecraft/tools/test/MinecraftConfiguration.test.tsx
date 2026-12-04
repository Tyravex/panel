// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
  act,
} from "@testing-library/react";
import type {
  MinecraftConfigurationView,
  MinecraftPropertyField,
} from "@shared/types";
import { renderWithUnsavedChanges } from "@/shared/lib/test/renderWithUnsavedChanges";
import { MinecraftConfiguration } from "../configuration/MinecraftConfiguration";

const mock = vi.hoisted(() => ({
  data: null as MinecraftConfigurationView | null,
  write: vi.fn(),
  error: null as unknown,
  readAt: 100,
  fetching: false,
  reload: vi.fn(),
  actor: 7,
  session: 1,
  pending: false,
}));
vi.mock("@/app/store/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { id: mock.actor }, sessionVersion: mock.session }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("../hooks/useMinecraftTools", () => ({
  useMinecraftRead: () => ({
    data: mock.data,
    error: mock.error,
    isFetching: mock.fetching,
    dataUpdatedAt: mock.readAt,
    refetch: mock.reload,
  }),
}));
vi.mock("../hooks/useMinecraftAction", () => ({
  useMinecraftAction: () => ({
    mutateAsync: mock.write,
    isPending: mock.pending,
    isSuccess: false,
  }),
}));
beforeEach(() => {
  mock.write.mockReset().mockResolvedValue({ revision: "b".repeat(64) });
  mock.error = null;
  mock.fetching = false;
  mock.readAt = 100;
  mock.actor = 7;
  mock.session = 1;
  mock.pending = false;
  mock.reload.mockReset();
  mock.data = {
    revision: "a".repeat(64),
    fields: [
      { key: "motd", type: "text", category: "presentation", maxLength: 1024 },
    ],
    values: { motd: "Original" },
    controlsEnabled: false,
    restartRequired: false,
  };
});
afterEach(cleanup);
function RefreshHarness({
  refresh,
  next = {},
}: {
  refresh: () => void;
  next?: { id?: string; admin?: boolean; motdOnly?: boolean };
}) {
  const [updates, setUpdates] = useState(0);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          refresh();
          setUpdates((value) => value + 1);
        }}
      >
        Refresh source
      </button>
      <MinecraftConfiguration
        {...{ id: "s", admin: false, motdOnly: true, ...(updates ? next : {}) }}
        canManage
        stopped
      />
    </>
  );
}
const motdField = () =>
  screen.getByLabelText(
    "services.minecraftTools.fields.motd",
  ) as HTMLTextAreaElement;
it("keeps writes disabled while the server is running", () => {
  renderWithUnsavedChanges(
    <MinecraftConfiguration
      id="s"
      admin={false}
      canManage
      stopped={false}
      motdOnly
    />,
  );
  fireEvent.change(
    screen.getByLabelText("services.minecraftTools.fields.motd"),
    { target: { value: "Changed" } },
  );
  expect(
    screen
      .getByRole("button", { name: "common.save" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(mock.write).not.toHaveBeenCalled();
});
it("preserves the editing revision after a concurrent server refresh", async () => {
  function Harness() {
    const [, update] = useState(0);
    return (
      <>
        <button
          onClick={() => {
            mock.data = {
              ...mock.data!,
              revision: "c".repeat(64),
              values: { motd: "External change" },
            };
            update((n) => n + 1);
          }}
        >
          External update
        </button>
        <MinecraftConfiguration
          id="s"
          admin={false}
          canManage
          stopped
          motdOnly
        />
      </>
    );
  }
  renderWithUnsavedChanges(<Harness />);
  fireEvent.change(
    screen.getByLabelText("services.minecraftTools.fields.motd"),
    { target: { value: "My edit" } },
  );
  fireEvent.click(screen.getByText("External update"));
  expect(
    (
      screen.getByLabelText(
        "services.minecraftTools.fields.motd",
      ) as HTMLTextAreaElement
    ).value,
  ).toBe("My edit");
  expect(
    screen.getByText("services.minecraftTools.newConfiguration"),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "common.save" }));
  await waitFor(() =>
    expect(mock.write).toHaveBeenCalledWith({
      operation: "config.save",
      input: { revision: "a".repeat(64), values: { motd: "My edit" } },
    }),
  );
});
it("keeps MOTD on its dedicated presentation page", () => {
  renderWithUnsavedChanges(
    <MinecraftConfiguration id="s" admin={false} canManage stopped />,
  );
  expect(
    screen.queryByLabelText("services.minecraftTools.fields.motd"),
  ).toBeNull();
});
it("updates a pristine form and its preview when a newer snapshot arrives", () => {
  renderWithUnsavedChanges(
    <RefreshHarness
      refresh={() => {
        mock.data = {
          ...mock.data!,
          revision: "c".repeat(64),
          values: { motd: "Current service MOTD" },
        };
        mock.readAt = 200;
      }}
    />,
  );
  fireEvent.click(screen.getByText("Refresh source"));
  expect(motdField().value).toBe("Current service MOTD");
  expect(
    screen.getByRole("region", {
      name: "services.minecraftTools.serverPreview.title",
    }).textContent,
  ).toContain("Current service MOTD");
  expect(
    screen.queryByText("services.minecraftTools.newConfiguration"),
  ).toBeNull();
  expect(
    screen
      .getByRole("button", { name: "common.save" })
      .hasAttribute("disabled"),
  ).toBe(true);
});
it("takes the latest base revision when editing starts after a pristine refresh", async () => {
  renderWithUnsavedChanges(
    <RefreshHarness
      refresh={() => {
        mock.data = {
          ...mock.data!,
          revision: "c".repeat(64),
          values: { motd: "Current" },
        };
        mock.readAt = 200;
      }}
    />,
  );
  fireEvent.click(screen.getByText("Refresh source"));
  fireEvent.change(motdField(), { target: { value: "Edited current value" } });
  fireEvent.click(screen.getByRole("button", { name: "common.save" }));
  await waitFor(() =>
    expect(mock.write).toHaveBeenCalledWith({
      operation: "config.save",
      input: {
        revision: "c".repeat(64),
        values: { motd: "Edited current value" },
      },
    }),
  );
});
it("keeps cached values and the dirty draft visible when refetch fails", () => {
  renderWithUnsavedChanges(
    <RefreshHarness
      refresh={() => {
        mock.error = new Error("MC_AGENT_UNAVAILABLE");
      }}
    />,
  );
  fireEvent.change(motdField(), { target: { value: "Local draft" } });
  fireEvent.click(screen.getByText("Refresh source"));
  expect(motdField().value).toBe("Local draft");
  expect(screen.getByRole("alert").textContent).toContain(
    "services.minecraftTools.configurationRefreshFailed",
  );
  expect(
    screen
      .getByRole("button", { name: "common.save" })
      .hasAttribute("disabled"),
  ).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "common.refresh" }));
  expect(mock.reload).toHaveBeenCalledOnce();
  expect(mock.write).not.toHaveBeenCalled();
});
it("does not discard a draft or send stale configuration while a refresh is pending", () => {
  renderWithUnsavedChanges(
    <RefreshHarness
      refresh={() => {
        mock.fetching = true;
      }}
    />,
  );
  fireEvent.change(motdField(), { target: { value: "Local draft" } });
  fireEvent.click(screen.getByText("Refresh source"));
  expect(screen.getByRole("status").textContent).toContain(
    "services.minecraftTools.configurationRefreshing",
  );
  expect(motdField().value).toBe("Local draft");
  fireEvent.submit(motdField().closest("form")!);
  expect(mock.write).not.toHaveBeenCalled();
});
it("renders one MOTD editor and one server list preview", () => {
  renderWithUnsavedChanges(
    <MinecraftConfiguration id="s" admin={false} canManage stopped motdOnly />,
  );
  expect(screen.getAllByRole("textbox")).toHaveLength(1);
  expect(
    screen.getAllByRole("region", {
      name: "services.minecraftTools.serverPreview.title",
    }),
  ).toHaveLength(1);
  expect(screen.queryByText("services.minecraftTools.motdPreview")).toBeNull();
});
it("places the checkbox name and help together, with its technical key only in the tooltip", () => {
  mock.data = {
    ...mock.data!,
    fields: [{ key: "pvp", type: "boolean", category: "gameplay" }],
    values: { pvp: "true" },
  };
  renderWithUnsavedChanges(
    <MinecraftConfiguration id="s" admin={false} canManage stopped />,
  );
  const checkbox = screen.getByRole("checkbox", {
    name: "services.minecraftTools.fields.pvp",
  });
  const label = checkbox.closest("label")!;
  expect(
    within(label).getByText("services.minecraftTools.fieldHelp.pvp"),
  ).toBeTruthy();
  expect(screen.queryByText("pvp")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "services.minecraftTools.fieldInfo" }),
  );
  expect(within(screen.getByRole("tooltip")).getByText("pvp")).toBeTruthy();
});
it.each(["service", "admin", "mode", "account", "session"])(
  "isolates the draft when the %s context changes",
  (context) => {
    const next =
      context === "service"
        ? { id: "other" }
        : context === "admin"
          ? { admin: true }
          : context === "mode"
            ? { motdOnly: false }
            : {};
    renderWithUnsavedChanges(
      <RefreshHarness
        next={next}
        refresh={() => {
          mock.data = {
            ...mock.data!,
            revision: "c".repeat(64),
            fields: [
              ...mock.data!.fields,
              { key: "pvp", type: "boolean", category: "gameplay" },
            ],
            values: { motd: "New context", pvp: "false" },
          };
          if (context === "account") mock.actor = 8;
          if (context === "session") mock.session = 2;
          mock.readAt = 200;
        }}
      />,
    );
    fireEvent.change(motdField(), { target: { value: "Private draft" } });
    fireEvent.click(screen.getByText("Refresh source"));
    if (context !== "mode") expect(motdField().value).toBe("New context");
    else
      expect(
        screen.queryByLabelText("services.minecraftTools.fields.motd"),
      ).toBeNull();
    expect(
      screen
        .getByRole("button", { name: "common.save" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(mock.write).not.toHaveBeenCalled();
  },
);
it("keeps an acknowledged save visible until a fresh read and then trusts that read", async () => {
  renderWithUnsavedChanges(
    <RefreshHarness
      refresh={() => {
        mock.readAt = 200;
      }}
    />,
  );
  fireEvent.change(motdField(), { target: { value: "Saved value" } });
  fireEvent.click(screen.getByRole("button", { name: "common.save" }));
  await waitFor(() =>
    expect(
      screen
        .getByRole("button", { name: "common.save" })
        .hasAttribute("disabled"),
    ).toBe(true),
  );
  expect(motdField().value).toBe("Saved value");
  fireEvent.click(screen.getByText("Refresh source"));
  expect(motdField().value).toBe("Original");
});
it("preserves the draft after a rejected CAS write", async () => {
  mock.write.mockRejectedValue(new Error("FILE_REVISION_CHANGED"));
  renderWithUnsavedChanges(
    <MinecraftConfiguration id="s" admin={false} canManage stopped motdOnly />,
  );
  fireEvent.change(motdField(), { target: { value: "Local draft" } });
  fireEvent.click(screen.getByRole("button", { name: "common.save" }));
  await waitFor(() => expect(mock.write).toHaveBeenCalledOnce());
  expect(motdField().value).toBe("Local draft");
  expect(
    screen
      .getByRole("button", { name: "common.save" })
      .hasAttribute("disabled"),
  ).toBe(false);
});
const readonlyControls: {
  field: MinecraftPropertyField;
  value: string;
  motdOnly?: boolean;
}[] = [
  {
    field: { key: "pvp", type: "boolean", category: "gameplay" },
    value: "true",
  },
  {
    field: {
      key: "gamemode",
      type: "select",
      category: "gameplay",
      options: ["survival", "creative"],
    },
    value: "survival",
  },
  {
    field: { key: "max-players", type: "integer", category: "players" },
    value: "20",
  },
  {
    field: { key: "resource-pack", type: "text", category: "presentation" },
    value: "https://example.test/pack.zip",
  },
  {
    field: { key: "motd", type: "text", category: "presentation" },
    value: "Welcome",
    motdOnly: true,
  },
];
it.each(readonlyControls)(
  "keeps $field.key disabled while its help remains keyboard accessible",
  ({ field, value, motdOnly = false }) => {
    mock.data = {
      ...mock.data!,
      fields: [field],
      values: { [field.key]: value },
    };
    renderWithUnsavedChanges(
      <MinecraftConfiguration
        id="s"
        admin={false}
        canManage={false}
        stopped
        motdOnly={motdOnly}
      />,
    );
    expect(
      screen
        .getByLabelText(`services.minecraftTools.fields.${field.key}`)
        .hasAttribute("disabled"),
    ).toBe(true);
    const info = screen.getByRole("button", {
      name: "services.minecraftTools.fieldInfo",
    });
    expect(info.hasAttribute("disabled")).toBe(false);
    act(() => info.focus());
    expect(document.activeElement).toBe(info);
    expect(
      within(screen.getByRole("tooltip")).getByText(field.key),
    ).toBeTruthy();
    expect(mock.write).not.toHaveBeenCalled();
  },
);
it("keeps help keyboard accessible during a pending save", () => {
  mock.pending = true;
  renderWithUnsavedChanges(
    <MinecraftConfiguration id="s" admin={false} canManage stopped motdOnly />,
  );
  expect(motdField().hasAttribute("disabled")).toBe(true);
  const info = screen.getByRole("button", {
    name: "services.minecraftTools.fieldInfo",
  });
  act(() => info.focus());
  expect(document.activeElement).toBe(info);
  expect(screen.getByRole("tooltip")).toBeTruthy();
});
