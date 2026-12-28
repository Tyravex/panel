import { beforeEach, describe, expect, it, vi } from "vitest";
import { prepareBatchTarget } from "../api/batchOperations";
import { preparePluginBatch } from "../model/prepareBatch";
import type { PluginBatchRow } from "../model/types";

vi.mock("../api/batchOperations", () => ({ prepareBatchTarget: vi.fn() }));
const row = (id: string): PluginBatchRow => ({
  target: {
    id,
    name: id,
    version: "2.0.0",
    source: "Official",
    action: "install",
    runtime: "native",
  },
  status: "pending",
});
describe("batch preflight lifecycle", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prepareBatchTarget).mockImplementation(async (target) => ({
      target,
      status: "pending",
    }));
  });
  it("cancels the remaining checks if access is lost while awaiting a preview", async () => {
    let active = true;
    vi.mocked(prepareBatchTarget).mockImplementationOnce(async (target) => {
      active = false;
      return { target, status: "pending" };
    });
    const publish = vi.fn();
    await preparePluginBatch(
      [row("one"), row("two")],
      () => active,
      publish,
      new AbortController().signal,
    );
    expect(prepareBatchTarget).toHaveBeenCalledTimes(1);
    expect(publish.mock.calls.map(([, item]) => item.status)).toEqual([
      "cancelled",
      "cancelled",
    ]);
  });
  it("aborts an in-flight read on close and dispatches no further previews", async () => {
    const controller = new AbortController();
    vi.mocked(prepareBatchTarget).mockImplementationOnce(
      (_target, signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener(
            "abort",
            () => reject(new Error("aborted")),
            { once: true },
          );
        }),
    );
    const publish = vi.fn();
    const work = preparePluginBatch(
      [row("one"), row("two")],
      () => true,
      publish,
      controller.signal,
    );
    controller.abort();
    await work;
    expect(prepareBatchTarget).toHaveBeenCalledTimes(1);
    expect(publish).not.toHaveBeenCalled();
  });
  it("continues after a definite non-authorization failure and preserves completed entries", async () => {
    vi.mocked(prepareBatchTarget).mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 409, data: { message: "PLUGIN_CATALOG_CHANGED" } },
    });
    const publish = vi.fn();
    await preparePluginBatch(
      [row("one"), { ...row("done"), status: "succeeded" }, row("two")],
      () => true,
      publish,
      new AbortController().signal,
    );
    expect(
      vi.mocked(prepareBatchTarget).mock.calls.map(([target]) => target.id),
    ).toEqual(["one", "two"]);
    expect(
      publish.mock.calls.map(([index, item]) => [index, item.status]),
    ).toEqual([
      [0, "failed"],
      [2, "pending"],
    ]);
  });
});
