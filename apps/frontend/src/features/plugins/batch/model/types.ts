export interface PluginBatchTarget {
  id: string;
  name: string;
  version: string;
  installedVersion?: string;
  action: "install" | "update";
  runtime: "native" | "package";
  source: string;
  repositoryId?: string;
  sha256?: string;
}
export type PluginBatchStatus =
  "pending" | "running" | "succeeded" | "failed" | "unknown" | "cancelled";
export interface PluginBatchRow {
  target: PluginBatchTarget;
  status: PluginBatchStatus;
  expectedUpdatedAt?: string;
  error?: string;
}
export const PLUGIN_BATCH_LIMIT = 20;
export const targetFingerprint = (target: PluginBatchTarget) =>
  JSON.stringify([
    target.id,
    target.runtime,
    target.action,
    target.version,
    target.installedVersion,
    target.repositoryId,
    target.sha256,
  ]);
