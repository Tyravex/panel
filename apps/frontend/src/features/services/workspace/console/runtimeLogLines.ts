import type { ServiceConsoleLine } from "./ServiceConsole";

export function hasNpmTermination(lines: ServiceConsoleLine[]) {
  return lines.some((line) =>
    /^npm (?:error|ERR!) signal SIGTERM\s*$/.test(line.text),
  );
}

export function runtimeLogLines(logs: string): ServiceConsoleLine[] {
  const occurrences = new Map<string, number>();
  return logs
    .slice(-65536)
    .split("\n")
    .filter(Boolean)
    .map((raw) => {
      const count = occurrences.get(raw) ?? 0;
      occurrences.set(raw, count + 1);
      const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z) (.*)$/.exec(
        raw,
      );
      // Docker timestamps keep IDs stable as older lines leave the bounded tail.
      return {
        id: `${raw}:${count}`,
        text: match?.[2] ?? raw,
        timestamp: match?.[1],
      };
    });
}
