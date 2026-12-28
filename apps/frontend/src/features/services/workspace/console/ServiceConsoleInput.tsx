import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { RefreshCw, Send } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { PrivateField, PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
import type { ServiceConsoleAvailability, ServiceConsoleResult } from "@shared/types";
import { workspaceCommand } from "@/entities/service/api/workspace.api";
import { workspaceError } from "@/entities/service/lib/workspaceError";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { rememberCommand, type ConsoleEntry } from "./consoleTranscript";

export function ServiceConsoleInput({
  id,
  enabled,
  running,
  controlsHref,
  docked = false,
  onEntry,
}: {
  id: string;
  enabled: boolean;
  running?: boolean;
  controlsHref?: string;
  docked?: boolean;
  onEntry?: (entry: ConsoleEntry) => void;
}) {
  const actor = useAuthStore((state) => state.user?.id);
  const session = useAuthStore((state) => state.sessionVersion);
  const hidden = usePrivateValue("secret");
  return (
    <ConsoleInput
      key={`${actor}:${session}:${id}:${hidden}`}
      id={id}
      enabled={enabled && actor !== undefined}
      running={running}
      account={`${actor}:${session}`}
      controlsHref={controlsHref}
      docked={docked}
      onEntry={onEntry}
    />
  );
}
function ConsoleInput({
  id,
  enabled,
  running,
  account,
  controlsHref,
  docked,
  onEntry,
}: {
  id: string;
  enabled: boolean;
  running?: boolean;
  account: string;
  controlsHref?: string;
  docked: boolean;
  onEntry?: (entry: ConsoleEntry) => void;
}) {
  const { t } = useTranslation();
  const hidden = usePrivateValue("secret");
  const [command, setCommand] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [controlsIssue, setControlsIssue] = useState(false);
  const history = useRef<string[]>([]);
  const cursor = useRef<number | null>(null);
  const draft = useRef("");
  const sending = useRef(false);
  const field = useRef<HTMLInputElement>(null);
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy) field.current?.focus();
    wasBusy.current = busy;
  }, [busy]);
  const emit = (text: string, kind: ConsoleEntry["kind"], commandId: string) =>
    onEntry?.({
      id: `local-console:${crypto.randomUUID()}`,
      text,
      timestamp: new Date().toISOString(),
      kind,
      commandId,
    });
  const availability = useQuery({
    queryKey: ["service-console-input", account, id, running],
    queryFn: ({ signal }) =>
      workspaceCommand<ServiceConsoleAvailability>(
        id,
        "runtime.console",
        {},
        signal,
      ),
    enabled,
    staleTime: 0,
    refetchOnReconnect: "always",
    refetchOnWindowFocus: true,
    retry: false,
  });
  const canSend =
    enabled &&
    running === true &&
    availability.isSuccess &&
    !availability.isFetching &&
    availability.data.supported === true &&
    availability.data.running === true &&
    !busy &&
    !hidden;
  const checking =
    availability.isPending || availability.isFetching || running === undefined;
  const description = availability.isError
    ? workspaceError(availability.error, t)
    : t(
        checking
          ? "services.workspace.console.input.checking"
          : availability.data?.reason === "STDIN_NOT_ENABLED"
            ? "services.workspace.console.input.stdinDisabled"
            : availability.data?.reason === "CONTROLS_REQUIRED"
              ? controlsHref
                ? "services.workspace.console.input.controlsRequired"
                : "services.workspace.console.input.controlsContactOwner"
              : running === false || availability.data?.running === false
                ? "services.workspace.console.input.stopped"
                : availability.data?.supported === true
                  ? availability.data.transport === "rcon"
                    ? "services.workspace.console.input.minecraftHelp"
                    : "services.workspace.console.input.help"
                  : "services.workspace.console.input.unavailable",
      );
  const valid =
    !!command.trim() &&
    new TextEncoder().encode(command).byteLength <= 1024 &&
    !/\p{Cc}/u.test(command);
  return (
    <section
      className={
        docked
          ? "space-y-2 border-t border-border-subtle bg-[#080d16] px-4 py-3"
          : "space-y-3 rounded-2xl border border-border-subtle bg-surface p-4"
      }
    >
      <form
        className="flex gap-2"
        aria-busy={busy}
        onSubmit={async (event) => {
          event.preventDefault();
          if (!canSend || !valid || sending.current) return;
          sending.current = true;
          history.current = rememberCommand(history.current, command);
          cursor.current = null;
          const commandId = crypto.randomUUID();
          emit(`> ${command}`, "command", commandId);
          setBusy(true);
          setError("");
          setReply("");
          setControlsIssue(false);
          try {
            const result = await workspaceCommand<ServiceConsoleResult>(
              id,
              "runtime.input",
              { command },
            );
            const response =
              result.reply || t("services.workspace.console.input.accepted");
            if (onEntry) emit(response, "reply", commandId);
            else setReply(response);
            setCommand("");
          } catch (reason) {
            setControlsIssue(
              ["MC_CONTROLS_REQUIRED", "MC_CONTROLS_UNAVAILABLE"].includes(
                getApiErrorMessage(reason),
              ),
            );
            setError(workspaceError(reason, t));
            emit(workspaceError(reason, t), "error", commandId);
          } finally {
            sending.current = false;
            setBusy(false);
          }
        }}
      >
        {docked && (
          <span
            aria-hidden="true"
            className="self-center font-mono text-primary"
          >
            &gt;
          </span>
        )}
        <label className="min-w-0 flex-1">
          <span className="sr-only">
            {t("services.workspace.console.input.label")}
          </span>
          <PrivateField kind="secret">
            <input
              ref={field}
              value={command}
              onChange={(event) => {
                setCommand(event.target.value);
                cursor.current = null;
              }}
              onKeyDown={(event) => {
                if (
                  event.nativeEvent.isComposing ||
                  event.altKey ||
                  event.ctrlKey ||
                  event.metaKey ||
                  event.shiftKey
                )
                  return;
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown")
                  return;
                if (!history.current.length) return;
                event.preventDefault();
                if (event.key === "ArrowUp") {
                  if (cursor.current === null) draft.current = command;
                  cursor.current = Math.max(
                    0,
                    (cursor.current ?? history.current.length) - 1,
                  );
                  setCommand(history.current[cursor.current]);
                } else if (cursor.current !== null) {
                  cursor.current += 1;
                  if (cursor.current >= history.current.length) {
                    cursor.current = null;
                    setCommand(draft.current);
                  } else setCommand(history.current[cursor.current]);
                }
              }}
              maxLength={1024}
              autoComplete="off"
              spellCheck={false}
              disabled={!canSend}
              type="text"
              placeholder={t("services.workspace.console.input.placeholder")}
              className="w-full rounded-xl border border-border-subtle bg-background px-4 py-2 font-mono text-sm disabled:opacity-40"
            />
          </PrivateField>
        </label>
        <button
          type="submit"
          disabled={!canSend || !valid}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm text-white disabled:opacity-40"
        >
          <Send size={16} />
          {t(`services.workspace.console.input.${busy ? "sending" : "send"}`)}
        </button>
      </form>
      <div className="flex items-start justify-between gap-3">
        <p
          role="status"
          className={`text-xs ${availability.isError ? "text-amber-300" : "text-text-secondary"}`}
        >
          {description}
        </p>
        <button
          type="button"
          aria-label={t("common.refresh")}
          title={t("common.refresh")}
          disabled={!enabled || availability.isFetching}
          onClick={() => void availability.refetch()}
          className="shrink-0 rounded-lg border border-border-subtle p-1.5 text-text-secondary hover:text-text-primary disabled:opacity-40"
        >
          <RefreshCw size={14} />
        </button>
      </div>
      {controlsHref &&
        (availability.data?.reason === "CONTROLS_REQUIRED" ||
          controlsIssue) && (
          <Link
            to={controlsHref}
            className="inline-flex text-sm font-medium text-primary hover:underline"
          >
            {t("services.workspace.console.input.configureControls")}
          </Link>
        )}
      {reply && (
        <pre
          role="status"
          className="max-h-40 overflow-auto whitespace-pre-wrap text-xs"
        >
          <PrivateValue
            kind="secret"
            value={reply.replace(/\p{Cc}/gu, (value) =>
              "\t\n".includes(value) ? value : "",
            )}
          />
        </pre>
      )}
      {error && !onEntry && !availability.isError && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
    </section>
  );
}
