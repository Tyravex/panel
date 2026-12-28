import { useState } from "react";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
import type { WorkspacePreferences } from "../preferences/useWorkspacePreferences";
import { ServiceConsole, type ServiceConsoleLine } from "./ServiceConsole";
import { ServiceConsoleInput } from "./ServiceConsoleInput";
import type { ConsoleEntry } from "./consoleTranscript";
import { ServicePermissionNotice } from "../../access/ServicePermissionNotice";

interface Props {
  id: string;
  enabled: boolean;
  running?: boolean;
  controlsHref?: string;
  canView: boolean;
  canSend: boolean;
  preferences: WorkspacePreferences;
  onChange: (patch: Partial<WorkspacePreferences>) => void;
  lines?: ServiceConsoleLine[];
  connected?: boolean;
}

export function ServiceInteractiveConsole(props: Props) {
  const actor = useAuthStore((state) => state.user?.id);
  const session = useAuthStore((state) => state.sessionVersion);
  const hidden = usePrivateValue("secret");
  // Never retain command history or replies across accounts, services or privacy changes.
  return (
    <InteractiveConsole
      key={`${actor}:${session}:${props.id}:${hidden}:${props.canSend}:${props.canView}`}
      {...props}
    />
  );
}

function InteractiveConsole({ canView, canSend, lines = [], ...props }: Props) {
  const [entries, setEntries] = useState<ConsoleEntry[]>([]);
  const input = canSend ? (
    <ServiceConsoleInput
      id={props.id}
      enabled={props.enabled}
      running={props.running}
      controlsHref={props.controlsHref}
      docked={canView}
      onEntry={
        canView
          ? (entry) => setEntries((current) => [...current, entry].slice(-200))
          : undefined
      }
    />
  ) : undefined;
  if (!canView)
    return (
      <>
        <ServicePermissionNotice console />
        {input}
      </>
    );
  const transcript = [...lines, ...entries].sort(
    (a, b) =>
      (Date.parse(a.timestamp ?? "") || 0) -
      (Date.parse(b.timestamp ?? "") || 0),
  );
  return (
    <ServiceConsole
      interactive={canSend}
      {...props}
      lines={transcript}
      input={input ?? <ServicePermissionNotice readOnly />}
    />
  );
}
