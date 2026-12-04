import { expect, it } from "vitest";
import {
  consoleTone,
  displayConsoleText,
  groupConsoleLines,
  isRconLifecycle,
} from "../consolePresentation";

it("filters only Minecraft RCON connection lifecycle messages", () => {
  expect(
    isRconLifecycle(
      "[19:21:58] [RCON Listener #1/INFO]: Thread RCON Client /127.0.0.1 started",
    ),
  ).toBe(true);
  expect(
    isRconLifecycle(
      "[19:21:58] [RCON Client /127.0.0.1 #7/INFO]: Thread RCON Client /127.0.0.1 shutting down",
    ),
  ).toBe(true);
  expect(
    isRconLifecycle("[RCON Client /127.0.0.1 #7/ERROR]: Connection failed"),
  ).toBe(false);
  expect(isRconLifecycle("[Server thread/INFO]: [Rcon] hello")).toBe(false);
});

it("removes a duplicate Minecraft clock only when the panel timestamp is available and enabled", () => {
  const line = {
    id: "log",
    timestamp: "2026-12-02T18:21:58Z",
    text: "[19:21:58] [Server thread/INFO]: ready",
  };
  expect(displayConsoleText(line, true)).toBe("[Server thread/INFO]: ready");
  expect(displayConsoleText(line, false)).toBe(line.text);
  expect(displayConsoleText({ ...line, timestamp: undefined }, true)).toBe(
    line.text,
  );
  expect(displayConsoleText({ ...line, kind: "reply" }, true)).toBe(line.text);
  expect(line.text.startsWith("[19:21:58]")).toBe(true);
});

it("associates only correlated replies and keeps unrelated raw logs separate", () => {
  const lines = [
    {
      id: "a",
      kind: "command" as const,
      text: "> help",
      commandId: "request-a",
    },
    { id: "b", text: "unrelated application log" },
    {
      id: "c",
      kind: "reply" as const,
      text: "help reply",
      commandId: "request-a",
    },
    {
      id: "d",
      kind: "reply" as const,
      text: "orphan reply",
      commandId: "request-b",
    },
  ];
  const groups = groupConsoleLines(lines);
  expect(groups).toHaveLength(3);
  expect(groups[0].replies.map((reply) => reply.id)).toEqual(["c"]);
  expect(groups[1].line.id).toBe("b");
  expect(groups[2].line.id).toBe("d");
});

it("highlights warnings and errors without treating command arguments as log levels", () => {
  expect(consoleTone({ id: "1", text: "[Server/WARN]: slow" })).toBe(
    "text-amber-300",
  );
  expect(consoleTone({ id: "2", text: "[Server/ERROR]: failed" })).toBe(
    "text-red-300",
  );
  expect(consoleTone({ id: "3", kind: "command", text: "> say ERROR" })).toBe(
    "text-sky-300",
  );
});
