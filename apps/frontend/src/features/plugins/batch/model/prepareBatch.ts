import { isAxiosError } from "axios";
import { prepareBatchTarget } from "../api/batchOperations";
import { batchError } from "./runBatch";
import type { PluginBatchRow } from "./types";

/** Preview requests are cancellable reads; losing authorization stops the remaining checks. */
export async function preparePluginBatch(
  rows: PluginBatchRow[],
  active: () => boolean,
  publish: (index: number, row: PluginBatchRow) => void,
  signal: AbortSignal,
) {
  let forbidden = false;
  for (const [index, row] of rows.entries()) {
    if (signal.aborted) return;
    if (!["pending", "failed"].includes(row.status)) continue;
    if (forbidden || !active()) {
      publish(index, { ...row, status: "cancelled" });
      continue;
    }
    try {
      const prepared = await prepareBatchTarget(row.target, signal);
      if (signal.aborted) return;
      publish(index, active() ? prepared : { ...row, status: "cancelled" });
    } catch (reason) {
      if (signal.aborted) return;
      const status = isAxiosError(reason) ? reason.response?.status : undefined;
      forbidden = status === 401 || status === 403;
      publish(index, { ...row, status: "failed", error: batchError(reason) });
    }
  }
}
