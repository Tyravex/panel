import { beforeEach, describe, expect, it, vi } from "vitest";
import { batchTargetState, mutateBatchTarget } from "../api/batchOperations";
import { batchError, runPluginBatch } from "../model/runBatch";
import type { PluginBatchRow } from "../model/types";

vi.mock("../api/batchOperations", async (original) => ({
  ...(await original<typeof import("../api/batchOperations")>()),
  batchTargetState: vi.fn(),
  mutateBatchTarget: vi.fn(),
}));
const state = vi.mocked(batchTargetState);
const mutate = vi.mocked(mutateBatchTarget);
const row = (id: string): PluginBatchRow => ({
  target: {
    id,
    name: id,
    version: "2.0.0",
    action: "install",
    runtime: "native",
    source: "Official",
  },
  status: "pending",
});
const httpError = (status?: number, message = "PLUGIN_CATALOG_CHANGED") => ({
  isAxiosError: true,
  response: status ? { status, data: { message } } : undefined,
});
const deferred = () => {
  let resolve!: (value: { version: string }) => void;
  const promise = new Promise<{ version: string }>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
describe("plugin batch execution", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    state.mockResolvedValue(undefined);
    mutate.mockResolvedValue({ version: "2.0.0" });
  });
  it("waits for the first mutation before starting the next item", async () => {
    const first = deferred();
    mutate.mockReturnValueOnce(first.promise);
    const publish = vi.fn();
    const execution = runPluginBatch(
      [row("one"), row("two")],
      () => true,
      publish,
    );
    await vi.waitFor(() => expect(mutate).toHaveBeenCalledTimes(1));
    expect(state).toHaveBeenCalledTimes(1);
    first.resolve({ version: "2.0.0" });
    await execution;
    expect(mutate.mock.calls.map(([item]) => item.target.id)).toEqual([
      "one",
      "two",
    ]);
    expect(
      publish.mock.calls.filter(([, item]) => item.status === "succeeded"),
    ).toHaveLength(2);
  });
  it("continues after a definite failure and retries only failed items", async () => {
    mutate.mockRejectedValueOnce(httpError(409));
    const rows = [row("one"), row("two")];
    const publish = (index: number, item: PluginBatchRow) => {
      rows[index] = item;
    };
    await runPluginBatch(rows.slice(), () => true, publish);
    expect(rows.map((item) => item.status)).toEqual(["failed", "succeeded"]);
    await runPluginBatch(rows.slice(), () => true, publish);
    expect(mutate.mock.calls.map(([item]) => item.target.id)).toEqual([
      "one",
      "two",
      "one",
    ]);
  });
  it.each([undefined, 500, 503])(
    "never replays an uncertain mutation (%s)",
    async (status) => {
      mutate.mockRejectedValueOnce(httpError(status));
      const rows = [row("one")];
      const publish = (index: number, item: PluginBatchRow) => {
        rows[index] = item;
      };
      await runPluginBatch(rows.slice(), () => true, publish);
      expect(rows[0]).toMatchObject({
        status: "unknown",
        error: "BATCH_UNKNOWN",
      });
      await runPluginBatch(rows.slice(), () => true, publish);
      expect(mutate).toHaveBeenCalledTimes(1);
    },
  );
  it.each([401, 403])("stops unsent items after HTTP %s", async (status) => {
    mutate.mockRejectedValueOnce(httpError(status));
    const publish = vi.fn();
    await runPluginBatch([row("one"), row("two")], () => true, publish);
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({ status: "cancelled" }),
    );
  });
  it("checks the confirming session again after an inventory request", async () => {
    let active = true;
    state.mockImplementationOnce(async () => {
      active = false;
      return undefined;
    });
    const publish = vi.fn();
    await runPluginBatch([row("one"), row("two")], () => active, publish);
    expect(mutate).not.toHaveBeenCalled();
    expect(
      publish.mock.calls.filter(([, item]) => item.status === "cancelled"),
    ).toHaveLength(2);
  });
  it("recognizes a completed request without installing again", async () => {
    state.mockResolvedValue({ version: "2.0.0", status: "DISABLED" });
    const publish = vi.fn();
    await runPluginBatch([row("one")], () => true, publish);
    expect(mutate).not.toHaveBeenCalled();
    expect(publish).toHaveBeenLastCalledWith(
      0,
      expect.objectContaining({ status: "succeeded" }),
    );
  });
  it("rejects an intervening install or version change before mutation", async () => {
    state.mockResolvedValue({ version: "1.5.0", status: "INSTALLING" });
    const publish = vi.fn();
    await runPluginBatch([row("one")], () => true, publish);
    expect(mutate).not.toHaveBeenCalled();
    expect(publish).toHaveBeenLastCalledWith(
      0,
      expect.objectContaining({
        status: "failed",
        error: "PLUGIN_CATALOG_CHANGED",
      }),
    );
  });
  it("does not report success for a response with an unexpected version", async () => {
    mutate.mockResolvedValue({ version: "3.0.0" });
    const publish = vi.fn();
    await runPluginBatch([row("one")], () => true, publish);
    expect(publish).toHaveBeenLastCalledWith(
      0,
      expect.objectContaining({ status: "unknown" }),
    );
  });
  it("rejects duplicate IDs and oversized batches before reading or writing", async () => {
    await expect(
      runPluginBatch([row("one"), row("one")], () => true, vi.fn()),
    ).rejects.toThrow("BATCH_INVALID");
    await expect(
      runPluginBatch(
        Array.from({ length: 21 }, (_, index) => row(String(index))),
        () => true,
        vi.fn(),
      ),
    ).rejects.toThrow("BATCH_INVALID");
    expect(state).not.toHaveBeenCalled();
    expect(mutate).not.toHaveBeenCalled();
  });
  it("never exposes arbitrary response text or secrets as an error code", () => {
    expect(batchError(httpError(400, "token=secret"))).toBe("BATCH_FAILED");
    expect(batchError(new Error("internal connection details"))).toBe(
      "BATCH_FAILED",
    );
  });
  it("forwards cancellation to inventory reads and never starts an aborted batch", async () => {
    const controller = new AbortController();
    await runPluginBatch([row("one")], () => true, vi.fn(), controller.signal);
    expect(state).toHaveBeenCalledWith(
      expect.objectContaining({ id: "one" }),
      controller.signal,
    );
    vi.clearAllMocks();
    controller.abort();
    const publish = vi.fn();
    await runPluginBatch([row("one")], () => true, publish, controller.signal);
    expect(state).not.toHaveBeenCalled();
    expect(mutate).not.toHaveBeenCalled();
    expect(publish).toHaveBeenCalledWith(
      0,
      expect.objectContaining({ status: "cancelled" }),
    );
  });
});
