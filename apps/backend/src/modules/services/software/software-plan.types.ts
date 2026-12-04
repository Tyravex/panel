import type {
  PreviewSoftwareChange,
  ServiceInstallPayloadV2,
} from '@shared/types';
import type { SoftwareArtifact } from './providers/minecraft-software.provider';
export interface SoftwarePlan {
  formatVersion: 1;
  input: PreviewSoftwareChange;
  before: ServiceInstallPayloadV2;
  payload: ServiceInstallPayloadV2;
  artifact: SoftwareArtifact | null;
  keepsData: boolean;
  backupRequired: boolean;
  replaces: string[];
  preserves: string[];
  warnings: string[];
  restoreOperationId?: string;
}
