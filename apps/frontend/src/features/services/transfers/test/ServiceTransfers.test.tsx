// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type {
  AdminService,
  ServiceTransferSummary,
  ServiceTransferView,
} from "@shared/types";
import { ServiceTransfers } from "../ServiceTransfers";
import { TransferProgress } from "../components/TransferProgress";
import { serviceTransfersApi } from "../api/serviceTransfersApi";
vi.mock("../api/serviceTransfersApi", () => ({
  serviceTransfersApi: {
    view: vi.fn(),
    preview: vi.fn(),
    apply: vi.fn(),
    control: vi.fn(),
  },
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (value: unknown) => unknown) =>
    select({ user: { id: 123 } }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
const service = {
  id: "service-a",
  name: "My service",
  updatedAt: "2026-12-21T12:00:00Z",
  installStatus: "INSTALLED",
} as AdminService;
const operation = {
  id: "transfer-a",
  serviceId: "service-a",
  serviceName: service.name,
  sourceNodeId: "source",
  targetNodeId: "target",
  sourcePorts: [],
  targetPorts: [],
  status: "PREPARED",
  phase: "PREFLIGHT",
  copyBackups: false,
  copiedBytes: 0,
  totalBytes: null,
  cutoverAt: null,
  cancelRequested: false,
  errorCode: null,
  createdAt: service.updatedAt,
  updatedAt: service.updatedAt,
  expiresAt: service.updatedAt,
  finishedAt: null,
} as ServiceTransferSummary;
const view: ServiceTransferView = {
  ready: true,
  active: null,
  history: [],
  nodes: [
    {
      id: "target",
      name: "Target node",
      capable: true,
      connected: true,
      addresses: [],
    },
  ],
};
const clients: QueryClient[] = [];
function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  clients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <ServiceTransfers service={service} />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.mocked(serviceTransfersApi.view).mockResolvedValue(view);
  vi.mocked(serviceTransfersApi.preview).mockResolvedValue(operation);
  vi.mocked(serviceTransfersApi.apply).mockResolvedValue(operation);
});
afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
  vi.clearAllMocks();
});
describe("admin node transfer controls", () => {
  it("does not offer a transfer before the additive migration is installed", async () => {
    vi.mocked(serviceTransfersApi.view).mockResolvedValue({
      ...view,
      ready: false,
    });
    show();
    await screen.findByText("services.transfers.migrationRequired");
    expect(screen.queryByRole("combobox")).toBeNull();
  });
  it("reviews a bounded plan and requires the exact service name before apply", async () => {
    show();
    await screen.findByText("Target node");
    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[0], { target: { value: "target" } });
    fireEvent.click(screen.getByText("services.transfers.preview"));
    await waitFor(() =>
      expect(serviceTransfersApi.preview).toHaveBeenCalledWith("service-a", {
        targetNodeId: "target",
        copyBackups: false,
        expectedUpdatedAt: service.updatedAt,
      }),
    );
    const apply = await screen.findByRole("button", {
      name: "services.transfers.apply",
    });
    expect((apply as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: service.name },
    });
    fireEvent.click(apply);
    await waitFor(() =>
      expect(serviceTransfersApi.apply).toHaveBeenCalledWith(
        "service-a",
        "transfer-a",
        "My service",
      ),
    );
  });
  it("never offers cancellation after the node assignment changes", () => {
    const control = vi.fn();
    render(
      <TransferProgress
        transfer={{
          ...operation,
          status: "UNKNOWN",
          phase: "RECOVERY_REQUIRED",
          cutoverAt: service.updatedAt,
        }}
        nodes={view.nodes}
        busy={false}
        onControl={control}
      />,
    );
    expect(screen.queryByText("services.transfers.cancel")).toBeNull();
    fireEvent.click(screen.getByText("services.transfers.resume"));
    expect(control).toHaveBeenCalledWith("resume");
  });
  it("shows real byte progress and a stopped destination only after confirmed completion", () => {
    render(
      <TransferProgress
        transfer={{
          ...operation,
          status: "COMPLETED",
          phase: "COMPLETED",
          copiedBytes: 1024,
          totalBytes: 1024,
        }}
        nodes={view.nodes}
        busy={false}
        onControl={vi.fn()}
      />,
    );
    expect((screen.getByRole("progressbar") as HTMLProgressElement).value).toBe(
      1024,
    );
    expect(screen.getByText("services.transfers.completedNote")).toBeTruthy();
    expect(screen.queryByText("services.transfers.resume")).toBeNull();
  });
});
