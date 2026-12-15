import type {
  PanelUpdateExecutorStatus,
  PanelUpdateSettings,
} from "@shared/types";
export interface UpdatePolicyProps {
  settings: PanelUpdateSettings;
  disabled: boolean;
  onChange: (field: string, value: unknown) => void;
  executorAvailable?: boolean;
  executorReason?: PanelUpdateExecutorStatus["reason"];
  canDownload?: boolean;
  canInstall?: boolean;
}
