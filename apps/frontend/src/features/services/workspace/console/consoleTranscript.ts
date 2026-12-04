export interface ConsoleEntry {
  id: string;
  text: string;
  timestamp: string;
  kind: "command" | "reply" | "error";
  commandId?: string;
}

export const COMMAND_HISTORY_LIMIT = 32;

export function rememberCommand(history: string[], command: string): string[] {
  if (history[history.length - 1] === command) return history;
  return [...history, command].slice(-COMMAND_HISTORY_LIMIT);
}
