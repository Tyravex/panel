import type { ServiceConsoleLine } from "./ServiceConsole";

// Match only the Minecraft RCON connection lifecycle, never command output.
export function isRconLifecycle(text: string): boolean {
  return /\[RCON (?:Listener|Client)[^\]]*\/INFO\]: Thread RCON Client \/\S+ (?:started|shutting down)\s*$/.test(
    text,
  );
}

export function displayConsoleText(
  line: ServiceConsoleLine,
  timestamps: boolean,
): string {
  if (
    !line.kind &&
    timestamps &&
    line.timestamp &&
    Number.isFinite(Date.parse(line.timestamp))
  ) {
    return line.text.replace(
      /^\[\d{2}:\d{2}:\d{2}\] (?=\[[^\]]+\/(?:INFO|WARN|ERROR|DEBUG|FATAL)\]:)/,
      "",
    );
  }
  return line.text;
}

export function consoleTone(line: ServiceConsoleLine): string | undefined {
  if (line.kind === "command") return "text-sky-300";
  if (line.kind === "error" || /(?:\bERROR\b|\bFATAL\b)/.test(line.text))
    return "text-red-300";
  if (/\bWARN(?:ING)?\b/.test(line.text)) return "text-amber-300";
  return undefined;
}

export interface ConsoleGroup {
  line: ServiceConsoleLine;
  replies: ServiceConsoleLine[];
}
export function groupConsoleLines(lines: ServiceConsoleLine[]): ConsoleGroup[] {
  const commands = new Map<string, ConsoleGroup>();
  for (const line of lines)
    if (line.kind === "command" && line.commandId)
      commands.set(line.commandId, { line, replies: [] });
  const result: ConsoleGroup[] = [];
  for (const line of lines) {
    const command = line.commandId ? commands.get(line.commandId) : undefined;
    if (command && line.kind !== "command") command.replies.push(line);
    else result.push(command ?? { line, replies: [] });
  }
  return result;
}
