import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import { useTranslation } from "react-i18next";
import { useUnsavedChanges } from "@/shared/lib/useUnsavedChanges";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
import { isSensitiveFile } from "@/shared/privacy/lib/sensitiveFile";
import { PrivateFileNotice } from "@/shared/privacy/ui/PrivateFileNotice";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  FileCode2,
  RotateCcw,
  Save,
  X,
} from "lucide-react";

type Props = {
  fileName: string;
  filePath: string;
  initialContent: string;
  isDemoMode: boolean;
  onBack: () => void;
  onSave?: (content: string) => void | string | Promise<void | string>;
  writable?: boolean;
  onEditingChange?: (blocked: boolean) => void;
  backLabel?: string;
};

const getLanguage = (fileName: string): string => {
  const name = fileName.toLowerCase();
  const extension = name.split(".").pop();

  if (name.startsWith(".env")) return "ini";
  if (name === "dockerfile") return "dockerfile";

  switch (extension) {
    case "json":
      return "json";
    case "yml":
    case "yaml":
      return "yaml";
    case "js":
    case "jsx":
      return "javascript";
    case "ts":
    case "tsx":
      return "typescript";
    case "properties":
    case "cfg":
    case "conf":
    case "config":
    case "ini":
    case "toml":
      return "ini";
    case "xml":
      return "xml";
    case "html":
      return "html";
    case "css":
      return "css";
    case "scss":
      return "scss";
    case "sh":
      return "shell";
    case "md":
      return "markdown";
    case "py":
      return "python";
    case "java":
      return "java";
    case "php":
      return "php";
    case "sql":
      return "sql";
    default:
      return "plaintext";
  }
};

const getLanguageLabel = (language: string): string => {
  const labels: Record<string, string> = {
    plaintext: "Plain Text",
    json: "JSON",
    yaml: "YAML",
    javascript: "JavaScript",
    typescript: "TypeScript",
    ini: "INI / Configuration",
    dockerfile: "Dockerfile",
    xml: "XML",
    html: "HTML",
    css: "CSS",
    scss: "SCSS",
    shell: "Shell",
    markdown: "Markdown",
    python: "Python",
    java: "Java",
    php: "PHP",
    sql: "SQL",
  };

  return labels[language] ?? language;
};

export function ServerFileEditor(props: Props) {
  const [source, setSource] = useState({
    filePath: props.filePath,
    initialContent: props.initialContent,
    revision: 0,
  });
  if (
    source.filePath !== props.filePath ||
    source.initialContent !== props.initialContent
  ) {
    setSource({
      filePath: props.filePath,
      initialContent: props.initialContent,
      revision: source.revision + 1,
    });
  }
  return <FileEditorSession key={source.revision} {...props} />;
}

const FileEditorSession = ({
  fileName,
  filePath,
  initialContent,
  isDemoMode,
  onBack,
  onSave,
  writable = isDemoMode,
  onEditingChange,
  backLabel,
}: Props) => {
  const { t } = useTranslation();
  const privateSecrets = usePrivateValue("secret");
  const hideFile =
    privateSecrets && (isSensitiveFile(filePath) || isSensitiveFile(fileName));
  const [content, setContent] = useState(initialContent);
  const [savedContent, setSavedContent] = useState(initialContent);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [showSaved, setShowSaved] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [cursorPosition, setCursorPosition] = useState({
    line: 1,
    column: 1,
  });

  const saveRef = useRef<() => void>(() => {});
  const keepEditingRef = useRef<HTMLButtonElement>(null);

  const language = useMemo(() => getLanguage(fileName), [fileName]);

  const isDirty = content !== savedContent;
  const unsaved = useUnsavedChanges(isDirty);
  useEffect(() => {
    onEditingChange?.(isDirty || saving);
  }, [isDirty, saving, onEditingChange]);
  useEffect(() => () => onEditingChange?.(false), [onEditingChange]);

  const lineCount = useMemo(
    () => Math.max(1, content.split("\n").length),
    [content],
  );

  const byteSize = useMemo(
    () => new TextEncoder().encode(content).length,
    [content],
  );

  useEffect(() => {
    if (!showDiscardDialog) return;

    keepEditingRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setShowDiscardDialog(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showDiscardDialog]);

  const handleSave = useCallback(async () => {
    if (!writable || saving) return;
    const submitted = content;
    setSaving(true);
    setSaveError("");
    try {
      const result = await onSave?.(submitted);
      const saved = typeof result === "string" ? result : submitted;
      setSavedContent(saved);
      setContent((current) => (current === submitted ? saved : current));
      setShowSaved(true);
    } catch {
      setSaveError(t("services.live.saveFailed"));
    } finally {
      setSaving(false);
    }
  }, [content, writable, saving, onSave, t]);

  // Monaco registers Ctrl+S once and invokes the latest save handler.
  useEffect(() => {
    saveRef.current = handleSave;
  }, [handleSave]);

  const handleReset = () => {
    setContent(savedContent);
    setShowSaved(false);
  };

  const handleBack = () => {
    if (isDirty) {
      setShowDiscardDialog(true);
      return;
    }

    onBack();
  };

  const handleDiscard = () => {
    setShowDiscardDialog(false);
    onBack();
  };

  const handleEditorMount: OnMount = (editor, monaco) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () =>
      saveRef.current(),
    );

    editor.onDidChangeCursorPosition(
      (event: {
        position: {
          lineNumber: number;
          column: number;
        };
      }) => {
        setCursorPosition({
          line: event.position.lineNumber,
          column: event.position.column,
        });
      },
    );
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
      {saveError && (
        <p role="alert" className="p-4 text-red-300">
          {saveError}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle p-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            aria-label={backLabel ?? t("servers.files.editorUi.backToFiles")}
            className="rounded-lg border border-border-subtle p-2 text-text-secondary transition-colors hover:bg-white/5 hover:text-text-primary"
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>

          <div className="flex min-w-0 items-center gap-3">
            <div className="rounded-xl bg-primary/10 p-2 text-primary">
              <FileCode2 size={20} aria-hidden="true" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-semibold text-text-primary">
                  {fileName}
                </h2>

                {isDirty && (
                  <span
                    title={t("servers.files.editorUi.unsavedChanges")}
                    className="size-2 shrink-0 rounded-full bg-amber-400"
                  />
                )}
              </div>

              <p className="truncate text-xs text-text-secondary">{filePath}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => unsaved.requestAction(handleReset)}
            disabled={!isDirty}
            className="inline-flex items-center gap-2 rounded-lg border border-border-subtle px-3 py-2 text-sm text-text-secondary transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw size={15} aria-hidden="true" />
            {t("servers.files.editorUi.reset")}
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={!writable || !isDirty || saving}
            title={
              writable
                ? t("services.live.saveHint")
                : t("servers.files.editorUi.apiUnavailable")
            }
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Save size={16} aria-hidden="true" />
            {t("servers.files.editorUi.save")}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-white/[0.02] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary">
          <span>
            {language === "plaintext"
              ? t("servers.files.editorUi.plainText")
              : language === "ini"
                ? t("servers.files.editorUi.configuration")
                : getLanguageLabel(language)}
          </span>
          <span>UTF-8</span>
          <span>{t("servers.files.editorUi.lines", { count: lineCount })}</span>
          <span>
            {t("servers.files.editorUi.cursorPosition", {
              line: cursorPosition.line,
              column: cursorPosition.column,
            })}
          </span>
        </div>

        <div className="text-xs">
          {isDirty ? (
            <span className="text-amber-400">
              {t("servers.files.editorUi.unsavedChanges")}
            </span>
          ) : showSaved ? (
            <span className="inline-flex items-center gap-1 text-emerald-400">
              <Check size={14} aria-hidden="true" />
              {t("services.live.saved")}
            </span>
          ) : (
            <span className="text-text-secondary">
              {t("servers.files.editorUi.noChanges")}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-start gap-2 border-b border-primary/20 bg-primary/5 px-4 py-3 text-xs leading-5 text-text-secondary">
        <AlertCircle
          size={16}
          className="mt-0.5 shrink-0 text-primary"
          aria-hidden="true"
        />
        {isDemoMode
          ? t("servers.files.editorUi.demoNotice")
          : writable
            ? t("services.live.filesNote")
            : t("servers.files.editorUi.contentUnavailable")}
      </div>

      <div className="h-[520px] bg-[#080d16] sm:h-[620px]">
        {hideFile ? (
          <PrivateFileNotice hasDraft={isDirty} />
        ) : (
          <Editor
            height="100%"
            path={`${isDemoMode ? "tyravex-demo" : "tyravex-service"}://${filePath}`}
            language={language}
            value={content}
            theme="vs-dark"
            loading={
              <div className="flex h-full items-center justify-center bg-[#080d16] text-sm text-text-secondary">
                {t("servers.files.editorUi.loading")}
              </div>
            }
            onMount={handleEditorMount}
            onChange={(value) => {
              setContent(value ?? "");
              setShowSaved(false);
            }}
            options={{
              readOnly: !writable,
              automaticLayout: true,
              fontFamily: "Consolas, 'Cascadia Code', 'Fira Code', monospace",
              fontSize: 13,
              lineHeight: 24,
              lineNumbers: "on",
              minimap: {
                enabled: true,
                maxColumn: 80,
              },
              wordWrap: "off",
              scrollBeyondLastLine: false,
              renderWhitespace: "selection",
              smoothScrolling: true,
              cursorBlinking: "smooth",
              cursorSmoothCaretAnimation: "on",
              bracketPairColorization: {
                enabled: true,
              },
              guides: {
                bracketPairs: true,
                indentation: true,
              },
              autoIndent: "advanced",
              formatOnPaste: true,
              tabSize: 2,
              insertSpaces: true,
              padding: {
                top: 16,
                bottom: 16,
              },
            }}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle px-4 py-3 text-xs text-text-secondary">
        <span className="truncate">{filePath}</span>

        <div className="flex items-center gap-3">
          <span>{t("servers.files.editorUi.bytes", { count: byteSize })}</span>
          <span>{t("servers.files.editorUi.saveShortcut")}</span>
        </div>
      </div>

      {showDiscardDialog && (
        <div
          role="presentation"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowDiscardDialog(false);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="discard-dialog-title"
            aria-describedby="discard-dialog-description"
            className="w-full max-w-md rounded-2xl border border-border-subtle bg-slate-900 p-6 shadow-2xl shadow-black/50"
          >
            <div className="flex items-start gap-4">
              <div className="rounded-xl bg-amber-500/10 p-3 text-amber-400">
                <AlertCircle size={22} aria-hidden="true" />
              </div>

              <div className="min-w-0 flex-1">
                <h3
                  id="discard-dialog-title"
                  className="text-lg font-semibold text-text-primary"
                >
                  {t("servers.files.editorUi.discardTitle")}
                </h3>

                <p
                  id="discard-dialog-description"
                  className="mt-2 text-sm leading-6 text-text-secondary"
                >
                  {t("servers.files.editorUi.unsavedInFile", { fileName })}
                </p>

                <p className="mt-3 text-xs text-text-secondary">
                  {t("servers.files.editorUi.discardDescription")}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                ref={keepEditingRef}
                type="button"
                onClick={() => setShowDiscardDialog(false)}
                className="rounded-lg border border-border-subtle px-4 py-2.5 text-sm font-medium text-text-secondary transition-colors hover:bg-white/5 hover:text-text-primary"
              >
                {t("servers.files.editorUi.keepEditing")}
              </button>

              <button
                type="button"
                onClick={handleDiscard}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500"
              >
                <X size={16} aria-hidden="true" />
                {t("servers.files.editorUi.discard")}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
