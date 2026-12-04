import { useState } from "react";
import { Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
import type { ServiceConsoleLine } from "./ServiceConsole";
import { displayConsoleText } from "./consolePresentation";

export function ConsoleExport({
  lines,
  timestamps,
}: {
  lines: ServiceConsoleLine[];
  timestamps: boolean;
}) {
  const { t } = useTranslation();
  const label = (key: string) => t(`services.workspace.console.${key}`);
  const hidden = usePrivateValue("secret");
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button
        type="button"
        title={label(hidden ? "exportPrivate" : "export")}
        aria-label={label("export")}
        disabled={hidden || !lines.length}
        className="rounded-lg p-2 text-text-secondary hover:bg-white/5 disabled:opacity-40"
        onClick={() => {
          if (hidden) return;
          setFailed(false);
          let url: string | undefined;
          try {
            const text = lines
              .map(
                (line) =>
                  `${timestamps && line.timestamp ? `${line.timestamp} ` : ""}${displayConsoleText(line, timestamps)}`,
              )
              .join("\n");
            url = URL.createObjectURL(
              new Blob([text], { type: "text/plain;charset=utf-8" }),
            );
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = "tyravex-console.log";
            anchor.click();
          } catch {
            setFailed(true);
          } finally {
            if (url) {
              const released = url;
              setTimeout(() => URL.revokeObjectURL(released), 1000);
            }
          }
        }}
      >
        <Download size={16} />
      </button>
      {failed && (
        <span role="alert" className="text-xs text-red-300">
          {label("exportFailed")}
        </span>
      )}
    </>
  );
}
