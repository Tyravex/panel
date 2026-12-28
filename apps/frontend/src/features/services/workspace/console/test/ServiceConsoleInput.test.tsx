// @vitest-environment jsdom
import type { ReactNode } from "react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from "@testing-library/react";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import type { ServiceConsoleAvailability } from "@shared/types";
import { MemoryRouter } from "react-router-dom";
import { ServiceConsoleInput } from "../ServiceConsoleInput";
import { ServiceInteractiveConsole } from "../ServiceInteractiveConsole";
import { defaultWorkspacePreferences } from "../../preferences/useWorkspacePreferences";
import { rememberCommand } from "../consoleTranscript";
const mock = vi.hoisted(() => ({
  command: vi.fn(),
  session: 1,
  hidden: false,
}));
vi.mock("@/entities/service/api/workspace.api", () => ({ workspaceCommand: mock.command }));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { id: 7 }, sessionVersion: mock.session }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/privacy/ui/PrivateValue", () => ({
  PrivateField: ({ children }: { children: ReactNode }) => <>{children}</>,
  PrivateValue: ({ value }: { value: string }) => <span>{value}</span>,
}));
vi.mock("@/shared/privacy/model/privacyMode.store", () => ({
  usePrivateValue: () => mock.hidden,
}));
const ready: ServiceConsoleAvailability = {
  supported: true,
  running: true,
  transport: "stdin",
  reason: "APPLICATION_INPUT",
};
let client: QueryClient;
beforeEach(() => {
  mock.command.mockReset();
  mock.session = 1;
  mock.hidden = false;
  onlineManager.setOnline(true);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  mock.command.mockImplementation((_id: string, op: string) =>
    Promise.resolve(
      op === "runtime.console" ? ready : { commandAccepted: true },
    ),
  );
});
afterEach(() => {
  cleanup();
  client.clear();
});
const view = (
  options: Partial<{
    id: string;
    running: boolean | undefined;
    enabled: boolean;
    controlsHref: string;
    integrated: boolean;
    canView: boolean;
    canSend: boolean;
  }> = {},
) => (
  <QueryClientProvider client={client}>
    <MemoryRouter>
      {options.integrated ? (
        <ServiceInteractiveConsole
          id={options.id ?? "service-1"}
          enabled={options.enabled ?? true}
          running={options.running ?? true}
          canView={options.canView ?? true}
          canSend={options.canSend ?? true}
          preferences={defaultWorkspacePreferences}
          onChange={vi.fn()}
          lines={[{ id: "log1", text: "application ready" }]}
          connected
        />
      ) : (
        <ServiceConsoleInput
          {...{ id: "service-1", enabled: true, running: true, ...options }}
        />
      )}
    </MemoryRouter>
  </QueryClientProvider>
);
it("keeps Minecraft input disabled and links authorized control setup", async () => {
  mock.command.mockResolvedValue({
    supported: false,
    running: true,
    transport: "rcon",
    reason: "CONTROLS_REQUIRED",
  });
  render(
    view({ controlsHref: "/services/service-1?section=minecraft-diagnostics" }),
  );
  await screen.findByText("services.workspace.console.input.controlsRequired");
  expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(true);
  expect(screen.getByRole("link").getAttribute("href")).toBe(
    "/services/service-1?section=minecraft-diagnostics",
  );
  fireEvent.submit(screen.getByRole("textbox").closest("form")!);
  expect(
    mock.command.mock.calls.some(
      ([, operation]) => operation === "runtime.input",
    ),
  ).toBe(false);
});
it("asks members without management access to contact the owner", async () => {
  mock.command.mockResolvedValue({
    supported: false,
    running: true,
    transport: "rcon",
    reason: "CONTROLS_REQUIRED",
  });
  render(view());
  await screen.findByText(
    "services.workspace.console.input.controlsContactOwner",
  );
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(true);
});
it("shows Minecraft-specific help only after controls are confirmed", async () => {
  mock.command.mockResolvedValue({
    supported: true,
    running: true,
    transport: "rcon",
    reason: "RCON_INPUT",
  });
  render(view());
  await screen.findByText("services.workspace.console.input.minecraftHelp");
  expect(
    screen.queryByText("services.workspace.console.input.help"),
  ).toBeNull();
  expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(false);
});
it("sends one application command and clears the local field", async () => {
  render(view());
  const field = screen.getByRole("textbox");
  await waitFor(() => expect(field.hasAttribute("disabled")).toBe(false));
  fireEvent.change(field, { target: { value: "status" } });
  fireEvent.click(
    screen.getByRole("button", {
      name: "services.workspace.console.input.send",
    }),
  );
  await screen.findByText("services.workspace.console.input.accepted");
  expect(mock.command).toHaveBeenCalledWith("service-1", "runtime.input", {
    command: "status",
  });
  expect((field as HTMLInputElement).value).toBe("");
});
it("does not send commands to a stopped service", async () => {
  render(view({ running: false }));
  await waitFor(() => expect(mock.command).toHaveBeenCalled());
  await screen.findByText("services.workspace.console.input.stopped");
  expect(
    screen
      .getByRole("button", { name: "services.workspace.console.input.send" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(mock.command.mock.calls.some(([, op]) => op === "runtime.input")).toBe(
    false,
  );
});
it("clears unsent input when navigating to another service", async () => {
  const rendered = render(view());
  await waitFor(() =>
    expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(false),
  );
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "private-command" },
  });
  rendered.rerender(view({ id: "service-2" }));
  await waitFor(() =>
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe(""),
  );
  expect(mock.command.mock.calls.some(([, op]) => op === "runtime.input")).toBe(
    false,
  );
});
it("keeps unknown runtime state distinct from a stopped service", async () => {
  render(view({ running: undefined }));
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(
    screen.getByText("services.workspace.console.input.checking"),
  ).toBeTruthy();
  expect(
    screen.queryByText("services.workspace.console.input.stopped"),
  ).toBeNull();
  expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(true);
  fireEvent.submit(screen.getByRole("textbox").closest("form")!);
  expect(mock.command.mock.calls.some(([, op]) => op === "runtime.input")).toBe(
    false,
  );
});
it("shows checking while availability is pending and enables only confirmed running input", async () => {
  let finish: ((value: ServiceConsoleAvailability) => void) | undefined;
  mock.command.mockReturnValue(
    new Promise<ServiceConsoleAvailability>((resolve) => {
      finish = resolve;
    }),
  );
  render(view());
  expect(
    screen.getByText("services.workspace.console.input.checking"),
  ).toBeTruthy();
  expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(true);
  await act(async () => {
    finish?.(ready);
    await Promise.resolve();
  });
  await screen.findByText("services.workspace.console.input.help");
  expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(false);
});
it("prioritizes the translated availability error over a stopped hint", async () => {
  mock.command.mockRejectedValue(
    new Error("SERVICE_CONSOLE_INPUT_UNAVAILABLE"),
  );
  render(view({ running: false }));
  await screen.findByText(
    "services.live.errors.SERVICE_CONSOLE_INPUT_UNAVAILABLE",
  );
  expect(screen.getAllByRole("status")).toHaveLength(1);
  expect(
    screen.queryByText("services.workspace.console.input.stopped"),
  ).toBeNull();
  expect(
    screen.queryByText("services.workspace.console.input.unavailable"),
  ).toBeNull();
  expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(true);
});
it("explains disabled stdin independently of power state", async () => {
  mock.command.mockResolvedValue({
    supported: false,
    running: true,
    transport: "stdin",
    reason: "STDIN_NOT_ENABLED",
  });
  render(view());
  await screen.findByText("services.workspace.console.input.stdinDisabled");
  expect(
    screen.queryByText("services.workspace.console.input.stopped"),
  ).toBeNull();
  expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(true);
});
it("does not trust a supported transport when the agent reports a stopped process", async () => {
  mock.command.mockResolvedValue({
    ...ready,
    running: false,
    reason: "STOPPED",
  });
  render(view());
  await screen.findByText("services.workspace.console.input.stopped");
  expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(true);
});
it("rechecks availability after reconnect without an automatic retry loop", async () => {
  mock.command
    .mockRejectedValueOnce(new Error("CONSOLE_AGENT_UNAVAILABLE"))
    .mockResolvedValue(ready);
  const rendered = render(view());
  await screen.findByText("services.live.errors.CONSOLE_AGENT_UNAVAILABLE");
  act(() => {
    onlineManager.setOnline(false);
  });
  await act(async () => {
    onlineManager.setOnline(true);
    await Promise.resolve();
  });
  await waitFor(() =>
    expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(false),
  );
  rendered.rerender(view());
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "status" },
  });
  expect(
    mock.command.mock.calls.filter(
      ([, operation]) => operation === "runtime.console",
    ),
  ).toHaveLength(2);
});
it("allows explicit refresh after an availability failure", async () => {
  mock.command
    .mockRejectedValueOnce(new Error("CONSOLE_AGENT_UNAVAILABLE"))
    .mockResolvedValue(ready);
  render(view());
  await screen.findByText("services.live.errors.CONSOLE_AGENT_UNAVAILABLE");
  fireEvent.click(screen.getByRole("button", { name: "common.refresh" }));
  await waitFor(() =>
    expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(false),
  );
  expect(
    mock.command.mock.calls.filter(
      ([, operation]) => operation === "runtime.console",
    ),
  ).toHaveLength(2);
});
it("rechecks a cached failure when fresh running state returns", async () => {
  mock.command
    .mockRejectedValueOnce(new Error("CONSOLE_AGENT_UNAVAILABLE"))
    .mockResolvedValue(ready);
  const rendered = render(view());
  await screen.findByText("services.live.errors.CONSOLE_AGENT_UNAVAILABLE");
  rendered.rerender(view({ running: undefined }));
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(
    screen.getByText("services.workspace.console.input.checking"),
  ).toBeTruthy();
  rendered.rerender(view());
  await waitFor(() =>
    expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(false),
  );
  expect(
    mock.command.mock.calls.filter(
      ([, operation]) => operation === "runtime.console",
    ),
  ).toHaveLength(3);
});
it("clears unsent commands when the authentication session changes", async () => {
  const rendered = render(view());
  await waitFor(() =>
    expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(false),
  );
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "private-command" },
  });
  mock.session = 2;
  rendered.rerender(view());
  expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("");
  expect(
    mock.command.mock.calls.some(
      ([, operation]) => operation === "runtime.input",
    ),
  ).toBe(false);
});
it("does not query or submit without console permission", async () => {
  render(view({ enabled: false }));
  expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(true);
  fireEvent.submit(screen.getByRole("textbox").closest("form")!);
  expect(mock.command).not.toHaveBeenCalled();
});
it("keeps sending disabled while privacy mode masks secrets", async () => {
  mock.hidden = true;
  render(view());
  await screen.findByText("services.workspace.console.input.help");
  expect(screen.getByRole("textbox").hasAttribute("disabled")).toBe(true);
  fireEvent.submit(screen.getByRole("textbox").closest("form")!);
  expect(
    mock.command.mock.calls.some(
      ([, operation]) => operation === "runtime.input",
    ),
  ).toBe(false);
});

it("keeps bounded in-memory history and avoids consecutive duplicates", () => {
  let history: string[] = [];
  for (let n = 0; n < 40; n++) history = rememberCommand(history, `say ${n}`);
  expect(history).toHaveLength(32);
  expect(history[0]).toBe("say 8");
  expect(rememberCommand(history, "say 39")).toBe(history);
});

it("docks input with logs, appends the command and reply, and recalls history with draft restoration", async () => {
  mock.command.mockImplementation((_id: string, op: string) =>
    Promise.resolve(
      op === "runtime.console"
        ? ready
        : { commandAccepted: true, reply: "players: 3" },
    ),
  );
  render(view({ integrated: true }));
  const input = screen.getByRole("textbox", {
    name: "services.workspace.console.input.label",
  }) as HTMLInputElement;
  await waitFor(() => expect(input.disabled).toBe(false));
  fireEvent.change(input, { target: { value: "list" } });
  fireEvent.submit(input.closest("form")!);
  await waitFor(() =>
    expect(screen.getByRole("log").textContent).toContain("players: 3"),
  );
  expect(screen.getByRole("log").textContent).toContain("> list");
  expect(screen.getByRole("log").textContent).toContain("application ready");
  expect(screen.getByRole("log").parentElement?.contains(input)).toBe(true);
  fireEvent.change(input, { target: { value: "unfinished" } });
  fireEvent.keyDown(input, { key: "ArrowUp" });
  expect(input.value).toBe("list");
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(input.value).toBe("unfinished");
  fireEvent.click(
    screen.getByRole("button", { name: "services.workspace.console.clear" }),
  );
  expect(screen.getByRole("log").textContent).not.toContain("players: 3");
});

it("clears local transcript and history on privacy changes and service navigation", async () => {
  const rendered = render(view({ integrated: true }));
  let input = screen.getByRole("textbox", {
    name: "services.workspace.console.input.label",
  }) as HTMLInputElement;
  await waitFor(() => expect(input.disabled).toBe(false));
  fireEvent.change(input, { target: { value: "private command" } });
  fireEvent.submit(input.closest("form")!);
  await waitFor(() => expect(input.value).toBe(""));
  mock.hidden = true;
  rendered.rerender(view({ integrated: true }));
  expect(screen.getByRole("log").textContent).not.toContain("private command");
  mock.hidden = false;
  rendered.rerender(view({ integrated: true, id: "service-2" }));
  input = screen.getByRole("textbox", {
    name: "services.workspace.console.input.label",
  });
  await waitFor(() => expect(input.disabled).toBe(false));
  fireEvent.keyDown(input, { key: "ArrowUp" });
  expect(input.value).toBe("");
});

it("does not expose output to a member who has only send permission", async () => {
  render(view({ integrated: true, canView: false }));
  expect(screen.queryByRole("log")).toBeNull();
  expect(screen.queryByText("application ready")).toBeNull();
});

it("never mounts command input for a member with view permission only", () => {
  render(view({ integrated: true, canSend: false }));
  expect(screen.getByRole("log")).toBeTruthy();
  expect(
    screen.queryByRole("textbox", {
      name: "services.workspace.console.input.label",
    }),
  ).toBeNull();
  expect(mock.command).not.toHaveBeenCalled();
  expect(screen.getByText("services.access.readOnly.title")).toBeTruthy();
});

it("keeps failed input editable and displays its error in the terminal without replaying it", async () => {
  mock.command.mockImplementation((_id: string, operation: string) =>
    operation === "runtime.console"
      ? Promise.resolve(ready)
      : Promise.reject(new Error("CONSOLE_AGENT_UNAVAILABLE")),
  );
  render(view({ integrated: true }));
  const input = screen.getByRole("textbox", {
    name: "services.workspace.console.input.label",
  }) as HTMLInputElement;
  await waitFor(() => expect(input.disabled).toBe(false));
  fireEvent.change(input, { target: { value: "list" } });
  fireEvent.submit(input.closest("form")!);
  await waitFor(() =>
    expect(screen.getByRole("log").textContent).toContain(
      "services.live.errors.CONSOLE_AGENT_UNAVAILABLE",
    ),
  );
  expect(input.value).toBe("list");
  expect(input.disabled).toBe(false);
  expect(
    mock.command.mock.calls.filter(
      ([, operation]) => operation === "runtime.input",
    ),
  ).toHaveLength(1);
});

it("never submits a second command while the first result is pending", async () => {
  let finish: ((value: { commandAccepted: boolean }) => void) | undefined;
  mock.command.mockImplementation((_id: string, operation: string) =>
    operation === "runtime.console"
      ? Promise.resolve(ready)
      : new Promise((resolve) => {
          finish = resolve;
        }),
  );
  render(view());
  const input = screen.getByRole("textbox") as HTMLInputElement;
  await waitFor(() => expect(input.disabled).toBe(false));
  fireEvent.change(input, { target: { value: "list" } });
  fireEvent.submit(input.closest("form")!);
  fireEvent.submit(input.closest("form")!);
  expect(
    screen
      .getByRole("button", { name: "services.workspace.console.input.sending" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(
    mock.command.mock.calls.filter(
      ([, operation]) => operation === "runtime.input",
    ),
  ).toHaveLength(1);
  await act(async () => finish?.({ commandAccepted: true }));
  await waitFor(() => expect(input.disabled).toBe(false));
});
