// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StrictMode } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { AlternativeLogin } from "../AlternativeLogin";
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  start: vi.fn(),
}));
vi.mock("@/shared/api/client", () => ({
  api: { get: mocks.get, post: mocks.post },
}));
vi.mock("@simplewebauthn/browser", () => ({
  browserSupportsWebAuthn: () => true,
  startAuthentication: mocks.start,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
beforeEach(() => {
  window.history.replaceState(null, "", "/login");
  vi.clearAllMocks();
  mocks.get.mockResolvedValue({
    data: { passkeys: true, providers: [{ id: "provider", name: "Provider" }] },
  });
});
afterEach(cleanup);
it("preserves the host MFA response after verifying a passkey", async () => {
  const result = vi.fn().mockResolvedValue(undefined);
  mocks.start.mockResolvedValue({ id: "credential" });
  mocks.post
    .mockResolvedValueOnce({
      data: { token: "ceremony", options: { challenge: "challenge" } },
    })
    .mockResolvedValueOnce({
      data: { mfaRequired: true, loginMethod: true, challengeToken: "mfa" },
    });
  render(<AlternativeLogin onResult={result} />);
  fireEvent.click(await screen.findByText("auth.loginMethods.passkey"));
  await waitFor(() =>
    expect(result).toHaveBeenCalledWith({
      mfaRequired: true,
      loginMethod: true,
      challengeToken: "mfa",
    }),
  );
  expect(mocks.post).toHaveBeenLastCalledWith("/auth/methods/passkeys/verify", {
    token: "ceremony",
    credential: { id: "credential" },
  });
});
it("does not continue login when the authenticator rejects the operation", async () => {
  const result = vi.fn();
  mocks.start.mockRejectedValue(new Error("cancelled"));
  mocks.post.mockResolvedValue({ data: { token: "ceremony", options: {} } });
  render(<AlternativeLogin onResult={result} />);
  fireEvent.click(await screen.findByText("auth.loginMethods.passkey"));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "auth.loginMethods.error",
  );
  expect(result).not.toHaveBeenCalled();
  expect(mocks.post).toHaveBeenCalledTimes(1);
});
it("hides unavailable methods without breaking native password login", async () => {
  mocks.get.mockResolvedValue({ data: { passkeys: false, providers: [] } });
  const { container } = render(<AlternativeLogin onResult={vi.fn()} />);
  await waitFor(() => expect(mocks.get).toHaveBeenCalled());
  expect(container.innerHTML).toBe("");
});
it("consumes an OAuth completion proof once under StrictMode and removes it from the URL", async () => {
  window.history.replaceState(null, "", "/login#method-result=single-use");
  mocks.post.mockResolvedValue({ data: { success: true } });
  const result = vi.fn().mockResolvedValue(undefined);
  render(
    <StrictMode>
      <AlternativeLogin onResult={result} />
    </StrictMode>,
  );
  await waitFor(() => expect(result).toHaveBeenCalledWith({ success: true }));
  expect(mocks.post).toHaveBeenCalledTimes(1);
  expect(mocks.post).toHaveBeenCalledWith("/auth/methods/result", {
    token: "single-use",
  });
  expect(window.location.hash).toBe("");
});
