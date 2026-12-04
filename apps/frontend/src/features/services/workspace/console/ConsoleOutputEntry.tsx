import { useState } from "react";
import { Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { serviceDate } from "@/features/services/lib/serviceFormatting";
import type { ConsoleGroup } from "./consolePresentation";
import { consoleTone, displayConsoleText } from "./consolePresentation";

export function ConsoleOutputEntry({
  group,
  timestamps,
  language,
}: {
  group: ConsoleGroup;
  timestamps: boolean;
  language: string;
}) {
  const { t } = useTranslation();
  const label = (key: string) => t(`services.workspace.console.${key}`);
  const hidden = usePrivateValue("secret");
  const [copyStatus, setCopyStatus] = useState("");
  const { line, replies } = group;
  const text = displayConsoleText(line, timestamps);
  const content = (
    <>
      {timestamps && line.timestamp && (
        <span className="mr-3 text-slate-500">
          {serviceDate(line.timestamp, language, true)}
        </span>
      )}
      {line.kind ? (
        <PrivateValue kind="secret" value={text || " "} />
      ) : (
        text || " "
      )}
    </>
  );
  if (line.kind !== "command" || !replies.length)
    return <div className={consoleTone(line)}>{content}</div>;
  return (
    <details
      open
      className="my-1 rounded-lg border border-sky-400/15 bg-sky-400/[0.03] px-2 py-1"
    >
      <summary className="cursor-pointer text-sky-300">{content}</summary>
      <div className="border-l border-border-subtle pl-3">
        {replies.map((reply) => (
          <ConsoleReply
            key={reply.id}
            text={reply.text}
            tone={consoleTone(reply)}
          />
        ))}
        <button
          type="button"
          disabled={hidden}
          aria-label={label("copyReply")}
          title={label("copyReply")}
          className="inline-flex items-center gap-1 font-sans text-xs text-text-secondary hover:text-text-primary disabled:opacity-40"
          onClick={async () => {
            if (hidden) return;
            try {
              await navigator.clipboard.writeText(
                replies.map((reply) => reply.text).join("\n"),
              );
              setCopyStatus(label("copied"));
            } catch {
              setCopyStatus(label("copyFailed"));
            }
          }}
        >
          <Copy size={12} />
          {label("copyReply")}
        </button>
        {copyStatus && (
          <span role="status" className="ml-2 font-sans text-xs">
            {copyStatus}
          </span>
        )}
      </div>
    </details>
  );
}

function ConsoleReply({ text, tone }: { text: string; tone?: string }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const long = text.length > 600 || text.split("\n").length > 6;
  const preview = text.split("\n").slice(0, 6).join("\n").slice(0, 600);
  return (
    <div className={tone}>
      <PrivateValue
        kind="secret"
        value={long && !expanded ? `${preview}…` : text}
      />
      {long && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="ml-2 font-sans text-xs text-primary hover:underline"
        >
          {t(
            `services.workspace.console.${expanded ? "collapseReply" : "expandReply"}`,
          )}
        </button>
      )}
    </div>
  );
}
