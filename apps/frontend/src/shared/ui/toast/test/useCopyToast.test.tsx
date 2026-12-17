// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { toast } from "../index";
import { useCopyToast } from "../useCopyToast";

vi.mock("../index", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("retries a rejected clipboard operation without including its sensitive value in the notification", async () => {
  const writeText = vi
    .fn()
    .mockRejectedValueOnce(new Error("Clipboard denied"))
    .mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  const context = { id: "service-one", name: "Minecraft Test" };
  const { result } = renderHook(() => useCopyToast(context));
  await act(() => result.current("private.example.invalid:25565"));
  const [message, options] = vi.mocked(toast.error).mock.calls[0];
  expect(JSON.stringify([message, options])).not.toContain(
    "private.example.invalid",
  );
  expect(options?.context).toEqual(context);
  await act(async () => {
    options?.action?.onClick();
  });
  expect(writeText).toHaveBeenCalledTimes(2);
  expect(writeText).toHaveBeenLastCalledWith("private.example.invalid:25565");
  expect(toast.success).toHaveBeenCalledWith("domains.ui.copied", {
    id: options?.id,
    context,
  });
});
