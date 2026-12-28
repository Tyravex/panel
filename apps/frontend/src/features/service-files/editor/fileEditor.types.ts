export type FileEditorProps = {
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
