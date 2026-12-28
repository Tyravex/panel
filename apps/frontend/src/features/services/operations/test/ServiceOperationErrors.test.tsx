// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createInstance, type i18n } from "i18next";
import { ServiceOperationsPanel } from "../ServiceOperationsPanel";
import { ServiceSftpPanel } from "../../sftp/ServiceSftpPanel";
import pl from "@/shared/i18n/locales/pl/services.json";
import en from "@/shared/i18n/locales/en/services.json";
import plCommon from "@/shared/i18n/locales/pl/common.json";
import enCommon from "@/shared/i18n/locales/en/common.json";

const mock = vi.hoisted(() => ({
  translate: vi.fn(),
  patch: vi.fn(),
  post: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: mock.translate }),
}));
vi.mock("@/shared/api/client", () => ({
  api: { patch: mock.patch, post: mock.post },
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: unknown) => unknown) =>
    select({ user: { id: 8 }, sessionVersion: 1 }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => ({
    refetch: vi.fn(),
    data:
      queryKey[0] === "service-sftp"
        ? {
            available: true,
            enabled: true,
            canWrite: false,
            canSecrets: false,
            credentials: [],
          }
        : {
            available: true,
            agentReady: true,
            canManage: true,
            events: [],
            policy: {
              serviceId: "s",
              enabled: true,
              desiredState: "RUNNING",
              maxAttempts: 2,
              initialDelaySeconds: 5,
              maxDelaySeconds: 60,
              resetAfterSeconds: 60,
              version: 1,
            },
          },
  }),
}));

let translator: i18n;
beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);
async function language(lng: string) {
  translator = createInstance();
  await translator.init({
    lng,
    fallbackLng: false,
    resources: {
      pl: { translation: { ...pl, ...plCommon } },
      en: { translation: { ...en, ...enCommon } },
    },
  });
  mock.translate.mockImplementation(translator.t.bind(translator));
}
function savePolicy() {
  fireEvent.change(
    screen.getByLabelText(translator.t("services.operations.maxAttempts")),
    { target: { value: "3" } },
  );
  fireEvent.click(
    screen.getByRole("button", { name: translator.t("common.save") }),
  );
}
function issueCredential() {
  fireEvent.change(screen.getByLabelText(translator.t("services.sftp.label")), {
    target: { value: "Test" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: translator.t("services.sftp.issue") }),
  );
}
describe.each(["pl", "en"])(
  "service operation error presentation in %s",
  (lng) => {
    it("translates automatic restart conflicts rather than rendering the backend code", async () => {
      await language(lng);
      mock.patch.mockRejectedValue({
        response: { data: { message: "SERVICE_RESTART_POLICY_CONFLICT" } },
      });
      render(<ServiceOperationsPanel id="s" />);
      savePolicy();
      await waitFor(() =>
        expect(screen.getByRole("alert").textContent).toBe(
          translator.t("services.live.errors.SERVICE_RESTART_POLICY_CONFLICT"),
        ),
      );
      expect(screen.getByRole("alert").textContent).not.toContain("SERVICE_");
    });
    it("translates SFTP failures rather than rendering the backend code", async () => {
      await language(lng);
      mock.post.mockRejectedValue({
        response: { data: { message: "SERVICE_SFTP_DISABLED" } },
      });
      render(<ServiceSftpPanel id="s" />);
      issueCredential();
      await waitFor(() =>
        expect(screen.getByRole("alert").textContent).toBe(
          translator.t("services.live.errors.SERVICE_SFTP_DISABLED"),
        ),
      );
      expect(screen.getByRole("alert").textContent).not.toContain("SERVICE_");
    });
    it("uses a translated fallback for unknown server errors", async () => {
      await language(lng);
      mock.post.mockRejectedValue(new Error("INTERNAL_UNTRANSLATED_ERROR"));
      render(<ServiceSftpPanel id="s" />);
      issueCredential();
      await waitFor(() =>
        expect(screen.getByRole("alert").textContent).toBe(
          translator.t("common.error"),
        ),
      );
    });
  },
);
