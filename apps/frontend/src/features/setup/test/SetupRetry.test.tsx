// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import enResource from "@/shared/i18n/locales/en/setup.json";
import { SetupPage } from "../ui/SetupPage";
import { useSetupWizard } from "../model/useSetupWizard";
import { setupRequestFailure } from "../model/setupRequestFailure";

const text = enResource.setup;
const api = vi.hoisted(() => ({
  checks: vi.fn(),
  finish: vi.fn(),
  status: vi.fn(),
}));
vi.mock("../api/setup.api", () => ({
  setupChecks: api.checks,
  finishSetup: api.finish,
  setupStatus: api.status,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { seconds?: number }) => {
      const value = (text as Record<string, unknown>)[key] ?? key;
      return typeof value === "string"
        ? value.replace("{{seconds}}", String(options?.seconds))
        : value;
    },
    i18n: { resolvedLanguage: "en", changeLanguage: vi.fn() },
  }),
}));

const failure = (
  status: number,
  data: unknown = {},
  headers: Record<string, unknown> = {},
) => ({ isAxiosError: true, response: { status, data, headers } });
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  localStorage.clear();
  api.checks.mockResolvedValue({ ready: true, checks: [] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("distinguishes an invalid code, throttling and unrelated server failures", () => {
  expect(setupRequestFailure(failure(401))).toEqual({ code: "tokenInvalid" });
  expect(setupRequestFailure(failure(500))).toEqual({ code: "error" });
  expect(setupRequestFailure(new Error("offline"))).toEqual({ code: "error" });
  expect(
    setupRequestFailure(
      failure(429, { retryAfterSeconds: 42 }, { "retry-after": "60" }),
    ),
  ).toEqual({ code: "rateLimited", retryAfterSeconds: 42 });
  expect(
    setupRequestFailure(failure(429, {}, { "retry-after": "18" })),
  ).toEqual({ code: "rateLimited", retryAfterSeconds: 18 });
});

it.each([
  {},
  { retryAfterSeconds: -1 },
  { retryAfterSeconds: "not-a-duration" },
  { retryAfterSeconds: null },
])(
  "uses a bounded fallback for old or invalid throttle responses: %j",
  (data) => {
    expect(setupRequestFailure(failure(429, data))).toEqual({
      code: "rateLimited",
      retryAfterSeconds: 60,
    });
    expect(
      setupRequestFailure(failure(429, { retryAfterSeconds: 1e100 })),
    ).toEqual({ code: "rateLimited", retryAfterSeconds: 3600 });
  },
);

it("shows only the invalid-code message and lets the user correct the code immediately", async () => {
  api.checks.mockRejectedValueOnce(failure(401));
  render(<SetupPage />);
  fireEvent.change(screen.getByLabelText(text.token), {
    target: { value: "ab".repeat(32) },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: text.check }));
  });
  expect(screen.getByRole("alert").textContent).toBe(text.tokenInvalid);
  expect(screen.getByRole("alert").textContent).toContain("Installation code");
  expect(screen.queryByRole("timer")).toBeNull();
  expect(
    (screen.getByRole("button", { name: text.check }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
  fireEvent.change(screen.getByLabelText(text.token), {
    target: { value: "cd".repeat(32) },
  });
  expect(screen.queryByRole("alert")).toBeNull();
});

it("displays the server countdown, preserves it when editing and sends nothing until an explicit retry", async () => {
  api.checks.mockRejectedValueOnce(failure(429, { retryAfterSeconds: 3 }));
  render(<SetupPage />);
  fireEvent.change(screen.getByLabelText(text.token), {
    target: { value: "ab".repeat(32) },
  });
  const check = () =>
    screen.getByRole("button", { name: text.check }) as HTMLButtonElement;
  await act(async () => {
    fireEvent.click(check());
  });
  expect(screen.getByRole("alert").textContent).toContain(text.rateLimited);
  expect(screen.getByRole("timer").textContent).toBe(
    text.retryCountdown.replace("{{seconds}}", "3"),
  );
  expect(check().disabled).toBe(true);
  fireEvent.change(screen.getByLabelText(text.token), {
    target: { value: "cd".repeat(32) },
  });
  fireEvent.click(check());
  act(() => vi.advanceTimersByTime(2000));
  expect(screen.getByRole("timer").textContent).toBe(
    text.retryCountdown.replace("{{seconds}}", "1"),
  );
  expect(api.checks).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByRole("timer").textContent).toBe(text.retryReady);
  expect(check().disabled).toBe(false);
  expect(api.checks).toHaveBeenCalledTimes(1);
  await act(async () => {
    fireEvent.click(check());
  });
  expect(api.checks).toHaveBeenCalledTimes(2);
  expect(api.checks).toHaveBeenLastCalledWith("cd".repeat(32));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("guards both check and completion calls during cooldown even outside disabled buttons", async () => {
  api.finish.mockRejectedValueOnce(failure(429, {}, { "retry-after": "5" }));
  const { result, unmount } = renderHook(() => useSetupWizard());
  act(() => {
    result.current.setToken("ab".repeat(32));
    result.current.setStep(4);
  });
  await act(async () => {
    await result.current.submit();
  });
  expect(result.current.error).toBe("rateLimited");
  expect(result.current.retrySeconds).toBe(5);
  await act(async () => {
    await result.current.submit();
    await result.current.check();
  });
  expect(api.finish).toHaveBeenCalledTimes(1);
  expect(api.checks).not.toHaveBeenCalled();
  expect(api.status).not.toHaveBeenCalled();
  act(() => {
    vi.setSystemTime(Date.now() + 20000);
    vi.advanceTimersByTime(1000);
  });
  expect(result.current.retrySeconds).toBe(0);
  expect(api.finish).toHaveBeenCalledTimes(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it("does not send duplicate readiness requests while an earlier check is pending", async () => {
  let resolve: (value: unknown) => void = () => undefined;
  api.checks.mockImplementation(
    () =>
      new Promise((accept) => {
        resolve = accept;
      }),
  );
  const { result } = renderHook(() => useSetupWizard());
  let pending: Promise<void>;
  act(() => {
    pending = result.current.check();
  });
  await act(async () => {
    await result.current.check();
  });
  expect(api.checks).toHaveBeenCalledTimes(1);
  await act(async () => {
    resolve({ ready: true, checks: [] });
    await pending;
  });
  expect(result.current.busy).toBe(false);
});
