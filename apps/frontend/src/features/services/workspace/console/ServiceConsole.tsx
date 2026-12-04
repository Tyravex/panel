import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ConsoleExport } from "./ConsoleExport";
import {
  ArrowDownToLine,
  Maximize2,
  Pause,
  Play,
  Search,
  Terminal,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { WorkspacePreferences } from "../preferences/useWorkspacePreferences";
import { consolePlainText } from "./consoleText";
import { ConsoleOutputEntry } from "./ConsoleOutputEntry";
import { groupConsoleLines, isRconLifecycle } from "./consolePresentation";

export interface ServiceConsoleLine {
  id: string;
  text: string;
  timestamp?: string;
  kind?: "command" | "reply" | "error";
  commandId?: string;
}
const emptyLines: ServiceConsoleLine[] = [];
export function ServiceConsole({
  preferences,
  onChange,
  lines = emptyLines,
  connected = false,
  input,
  interactive = !!input,
}: {
  preferences: WorkspacePreferences;
  onChange: (patch: Partial<WorkspacePreferences>) => void;
  lines?: ServiceConsoleLine[];
  connected?: boolean;
  input?: ReactNode;
  interactive?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n?.resolvedLanguage ?? i18n?.language ?? "en";
  const label = (key: string) => t(`services.workspace.console.${key}`);
  const [search, setSearch] = useState("");
  const [paused, setPaused] = useState<ServiceConsoleLine[] | null>(null);
  const [cleared, setCleared] = useState<Set<string>>(new Set());
  const [hideRcon, setHideRcon] = useState(false);
  const [seen, setSeen] = useState(() => new Set(lines.map((line) => line.id)));
  const [expanded, setExpanded] = useState(false);
  const output = useRef<HTMLDivElement>(null);
  const incoming = useMemo(
    () =>
      lines
        .slice(-2000)
        .map((line) => ({ ...line, text: consolePlainText(line.text) })),
    [lines],
  );
  const source = paused ?? incoming;
  const visible = useMemo(() => {
    return source
      .filter(
        (line) =>
          !cleared.has(line.id) &&
          (!hideRcon || line.kind || !isRconLifecycle(line.text)),
      )
      .filter((line) => line.text.toLowerCase().includes(search.toLowerCase()));
  }, [source, cleared, search, hideRcon]);
  const groups = groupConsoleLines(visible);
  const baseline = paused ? new Set(paused.map((line) => line.id)) : seen;
  const unread =
    !paused && preferences.autoScroll
      ? 0
      : incoming.filter(
          (line) =>
            !baseline.has(line.id) &&
            !cleared.has(line.id) &&
            (!hideRcon || line.kind || !isRconLifecycle(line.text)) &&
            line.text.toLowerCase().includes(search.toLowerCase()),
        ).length;
  useEffect(() => {
    if (preferences.autoScroll && output.current)
      output.current.scrollTop = output.current.scrollHeight;
  }, [visible, preferences.autoScroll]);
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-border-subtle bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Terminal size={17} className="text-primary" />
          {label("title")}
        </h2>
        <span
          className={`flex items-center gap-2 text-xs ${connected ? "text-emerald-300" : "text-text-secondary"}`}
        >
          <span
            className={`size-2 rounded-full ${connected ? "bg-emerald-400" : "bg-slate-500"}`}
          />
          {label(connected ? "connected" : "unavailable")}
        </span>
      </header>
      <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle px-3 py-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-border-subtle px-2 py-1.5">
          <Search size={14} className="text-text-secondary" />
          <input
            aria-label={label("search")}
            placeholder={label("search")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="min-w-0 w-full bg-transparent text-xs outline-none"
          />
        </label>
        <button
          type="button"
          disabled={!connected && !source.length}
          aria-pressed={paused !== null}
          title={label(paused ? "resume" : "pause")}
          aria-label={label(paused ? "resume" : "pause")}
          onClick={() => setPaused(paused ? null : incoming)}
          className="rounded-lg p-2 text-text-secondary hover:bg-white/5 disabled:opacity-40"
        >
          {paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
        <button
          type="button"
          aria-label={label("clear")}
          title={label("clear")}
          disabled={!source.length}
          onClick={() => setCleared(new Set(source.map((line) => line.id)))}
          className="rounded-lg p-2 text-text-secondary hover:bg-white/5 disabled:opacity-40"
        >
          <Trash2 size={16} />
        </button>
        <button
          type="button"
          aria-label={label("expand")}
          title={label("expand")}
          aria-pressed={expanded}
          onClick={() => setExpanded(!expanded)}
          className="rounded-lg p-2 text-text-secondary hover:bg-white/5"
        >
          <Maximize2 size={16} />
        </button>
        <ConsoleExport lines={visible} timestamps={preferences.timestamps} />
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-border-subtle px-4 py-2 text-xs text-text-secondary">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={preferences.wrapLines}
            onChange={(event) => onChange({ wrapLines: event.target.checked })}
            className="accent-primary"
          />
          {label("wrap")}
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={hideRcon}
            onChange={(event) => setHideRcon(event.target.checked)}
            className="accent-primary"
          />
          {label("hideRcon")}
        </label>
        {unread > 0 && (
          <button
            type="button"
            className="ml-auto inline-flex items-center gap-1 text-primary"
            onClick={() => {
              setPaused(null);
              setSeen(new Set(incoming.map((line) => line.id)));
              requestAnimationFrame(() => {
                if (output.current)
                  output.current.scrollTop = output.current.scrollHeight;
              });
            }}
          >
            <ArrowDownToLine size={14} />
            {label("latest")} ({unread})
          </button>
        )}
      </div>
      {paused && (
        <p
          role="status"
          className="bg-amber-400/10 px-4 py-2 text-xs text-amber-300"
        >
          {label("paused")}
        </p>
      )}
      <div
        ref={output}
        role="log"
        aria-label={label("output")}
        aria-live="off"
        tabIndex={0}
        onScroll={() => {
          const element = output.current;
          if (
            !paused &&
            element &&
            element.scrollHeight - element.scrollTop - element.clientHeight < 24
          )
            setSeen(new Set(incoming.map((line) => line.id)));
        }}
        className={`overflow-auto bg-[#080d16] p-4 font-mono leading-6 text-slate-200 ${expanded ? "h-[75vh] min-h-96" : preferences.compact ? "h-[420px]" : "h-[540px]"} ${preferences.wrapLines ? "whitespace-pre-wrap [overflow-wrap:anywhere]" : "whitespace-pre"}`}
        style={{ fontSize: preferences.fontSize }}
      >
        {visible.length ? (
          groups.map((group) => (
            <ConsoleOutputEntry
              key={group.line.id}
              group={group}
              timestamps={preferences.timestamps}
              language={language}
            />
          ))
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 whitespace-normal text-center font-sans">
            <div className="rounded-2xl border border-slate-700/60 bg-slate-800/30 p-4">
              <Terminal size={30} className="text-slate-500" />
            </div>
            <p className="text-sm font-medium">
              {label(
                search ? "noMatches" : connected ? "empty" : "unavailable",
              )}
            </p>
            <p className="max-w-md text-xs leading-6 text-slate-500">
              {label(connected ? "emptyHelp" : "unavailableHelp")}
            </p>
          </div>
        )}
      </div>
      {input}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle px-4 py-3 text-xs text-text-secondary">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="accent-primary"
            checked={preferences.autoScroll}
            onChange={(event) => {
              setSeen(new Set(incoming.map((line) => line.id)));
              onChange({ autoScroll: event.target.checked });
            }}
          />
          <ArrowDownToLine size={14} />
          {label("autoScroll")}
        </label>
        <span>{label(interactive ? "input.historyHelp" : "readOnly")}</span>
      </footer>
      {preferences.advanced && (
        <div className="flex flex-wrap items-center gap-4 border-t border-border-subtle px-4 py-3 text-xs text-text-secondary">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={preferences.timestamps}
              onChange={(event) =>
                onChange({ timestamps: event.target.checked })
              }
              className="accent-primary"
            />
            {label("timestamps")}
          </label>
          <label className="flex items-center gap-2">
            {label("fontSize")}
            <select
              value={preferences.fontSize}
              onChange={(event) =>
                onChange({
                  fontSize: Number(event.target.value) as 12 | 14 | 16,
                })
              }
              className="rounded border border-border-subtle bg-surface px-2 py-1"
            >
              {[12, 14, 16].map((size) => (
                <option key={size} value={size}>
                  {size} px
                </option>
              ))}
            </select>
          </label>
          <span>{label("buffer")}</span>
        </div>
      )}
    </section>
  );
}
