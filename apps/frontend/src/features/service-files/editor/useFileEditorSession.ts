import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { isSensitiveFile } from "@/shared/privacy/lib/sensitiveFile";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
import type { OnMount } from "@monaco-editor/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { FileEditorProps } from "./fileEditor.types";
import { getLanguage } from "./fileEditorLanguage";

// The parent keys this hook by source revision to isolate each file's draft and save lifecycle.
export function useFileEditorSession({
  fileName,
  filePath,
  initialContent,
  isDemoMode,
  onBack,
  onSave,
  writable = isDemoMode,
  onEditingChange,
}: FileEditorProps) {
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

  return {
    t,
    hideFile,
    content,
    setContent,
    saving,
    saveError,
    showSaved,
    setShowSaved,
    showDiscardDialog,
    setShowDiscardDialog,
    cursorPosition,
    keepEditingRef,
    language,
    isDirty,
    unsaved,
    lineCount,
    byteSize,
    handleSave,
    handleReset,
    handleBack,
    handleDiscard,
    handleEditorMount,
  };
}
