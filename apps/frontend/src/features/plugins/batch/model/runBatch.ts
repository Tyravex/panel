import { isAxiosError } from "axios";
import {
  batchTargetState,
  mutateBatchTarget,
  targetCompleted,
} from "../api/batchOperations";
import { PLUGIN_BATCH_LIMIT, type PluginBatchRow } from "./types";

export const batchError = (reason: unknown) => {
  const code: unknown = isAxiosError(reason)
    ? reason.response?.data?.message
    : reason instanceof Error
      ? reason.message
      : null;
  return typeof code === "string" && /^[A-Z][A-Z0-9_]{1,100}$/.test(code)
    ? code
    : "BATCH_FAILED";
};
/** Mutations are serial, never replayed after an ambiguous response, and scoped to the confirming session. */
export async function runPluginBatch(
  rows: PluginBatchRow[],
  active: () => boolean,
  publish: (index: number, row: PluginBatchRow) => void,
  signal?: AbortSignal,
) {
  if (
    rows.length > PLUGIN_BATCH_LIMIT ||
    new Set(rows.map((row) => row.target.id)).size !== rows.length
  )
    throw Error("BATCH_INVALID");
  let forbidden = false;
  for (const [index, row] of rows.entries()) {
    if (!["pending", "failed"].includes(row.status)) continue;
    if (signal?.aborted || !active() || forbidden) {
      publish(index, { ...row, status: "cancelled" });
      continue;
    }
    publish(index, { ...row, status: "running", error: undefined });
    let sent = false;
    try {
      const current = await batchTargetState(row.target, signal);
      if (targetCompleted(row.target, current)) {
        publish(index, { ...row, status: "succeeded" });
        continue;
      }
      if (
        (row.target.action === "install" && current) ||
        (row.target.action === "update" &&
          (!current ||
            current.version !== row.target.installedVersion ||
            !["INSTALLED", "DISABLED"].includes(current.status)))
      )
        throw Error("PLUGIN_CATALOG_CHANGED");
      if (signal?.aborted || !active()) {
        publish(index, { ...row, status: "cancelled" });
        continue;
      }
      sent = true;
      const result = (await mutateBatchTarget(row)) as { version?: unknown };
      if (result.version !== row.target.version) throw Error("BATCH_UNKNOWN");
      publish(index, { ...row, status: "succeeded", error: undefined });
    } catch (reason) {
      const status = isAxiosError(reason) ? reason.response?.status : undefined;
      forbidden = status === 401 || status === 403;
      const uncertain =
        sent && (!isAxiosError(reason) || !status || status >= 500);
      publish(index, {
        ...row,
        status: uncertain ? "unknown" : "failed",
        error: uncertain ? "BATCH_UNKNOWN" : batchError(reason),
      });
    }
  }
}
