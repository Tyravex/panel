// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { ServiceConsole, type ServiceConsoleLine } from "../ServiceConsole";
import { defaultWorkspacePreferences } from "../../preferences/useWorkspacePreferences";

const privacy = vi.hoisted(() => ({ hidden: false }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/privacy/model/privacyMode.store", () => ({
  usePrivateValue: () => privacy.hidden,
}));
beforeEach(() => {
  privacy.hidden = false;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const props = {
  preferences: defaultWorkspacePreferences,
  onChange: vi.fn(),
  connected: true,
};

it("keeps replies collapsible and copies the full reply rather than its preview", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  const reply = "long response ".repeat(80);
  const lines: ServiceConsoleLine[] = [
    { id: "c", text: "> help", kind: "command", commandId: "req" },
    { id: "r", text: reply, kind: "reply", commandId: "req" },
  ];
  render(<ServiceConsole {...props} lines={lines} />);
  expect(screen.queryByText(reply.trim())).toBeNull();
  fireEvent.click(
    screen.getByRole("button", {
      name: "services.workspace.console.expandReply",
    }),
  );
  expect(screen.getByText(reply.trim())).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", {
      name: "services.workspace.console.copyReply",
    }),
  );
  await waitFor(() => expect(writeText).toHaveBeenCalledWith(reply));
  fireEvent.click(
    screen.getByRole("button", {
      name: "services.workspace.console.collapseReply",
    }),
  );
  expect(screen.queryByText(reply.trim())).toBeNull();
});

it("hides only RCON lifecycle lines and restores them without changing the source", () => {
  const lines = [
    {
      id: "1",
      text: "[20:01:02] [RCON Listener #1/INFO]: Thread RCON Client /127.0.0.1 started",
    },
    { id: "2", text: "[Server thread/INFO]: [Rcon] hello" },
  ];
  render(<ServiceConsole {...props} lines={lines} />);
  fireEvent.click(
    screen.getByRole("checkbox", {
      name: "services.workspace.console.hideRcon",
    }),
  );
  expect(screen.queryByText(lines[0].text)).toBeNull();
  expect(screen.getByText(lines[1].text)).toBeTruthy();
  fireEvent.click(
    screen.getByRole("checkbox", {
      name: "services.workspace.console.hideRcon",
    }),
  );
  expect(screen.getByText(lines[0].text)).toBeTruthy();
  expect(lines).toHaveLength(2);
});

it("counts new lines while auto-scroll is disabled without toggling the preference", () => {
  const preferences = { ...defaultWorkspacePreferences, autoScroll: false };
  const view = render(
    <ServiceConsole
      {...props}
      preferences={preferences}
      lines={[{ id: "1", text: "old" }]}
    />,
  );
  view.rerender(
    <ServiceConsole
      {...props}
      preferences={preferences}
      lines={[
        { id: "1", text: "old" },
        { id: "2", text: "new" },
      ]}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", {
      name: "services.workspace.console.latest (1)",
    }),
  );
  expect(screen.queryByRole("button", { name: /console.latest/ })).toBeNull();
  expect(
    (
      screen.getByRole("checkbox", {
        name: "services.workspace.console.autoScroll",
      }) as HTMLInputElement
    ).checked,
  ).toBe(false);
});

it("blocks clipboard and downloads in Privacy mode", () => {
  privacy.hidden = true;
  const writeText = vi.fn();
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  render(
    <ServiceConsole
      {...props}
      lines={[
        { id: "c", text: "> secret", kind: "command", commandId: "req" },
        { id: "r", text: "private response", kind: "reply", commandId: "req" },
      ]}
    />,
  );
  const copy = screen.getByRole("button", {
    name: "services.workspace.console.copyReply",
  });
  expect(copy.hasAttribute("disabled")).toBe(true);
  fireEvent.click(copy);
  expect(writeText).not.toHaveBeenCalled();
  expect(
    screen
      .getByRole("button", { name: "services.workspace.console.export" })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(screen.queryByText("private response")).toBeNull();
});

it("exports only filtered lines and preserves wrapped content", () => {
  let exported: Blob | undefined;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn((blob: Blob) => {
      exported = blob;
      return "blob:console";
    }),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  render(
    <ServiceConsole
      {...props}
      lines={[
        { id: "1", text: "keep this" },
        { id: "2", text: "omit this" },
      ]}
    />,
  );
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "keep" } });
  fireEvent.click(
    screen.getByRole("button", { name: "services.workspace.console.export" }),
  );
  expect(click).toHaveBeenCalledOnce();
  expect(exported?.size).toBe(new TextEncoder().encode("keep this").length);
  expect(exported?.type).toBe("text/plain;charset=utf-8");
});
