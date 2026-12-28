// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { ServiceLifecycleActions } from "../../components/ServiceLifecycleActions";

const mocks = vi.hoisted(() => ({
  permissions: ["service:manage:any"],
  runtime: vi.fn(),
  refetch: vi.fn(),
  lifecycle: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (s: unknown) => unknown) =>
    select({ user: { permissions: mocks.permissions } }),
}));
vi.mock("../../workspace/hooks/useServiceRuntime", () => ({
  useServiceRuntime: mocks.runtime,
}));
vi.mock("../../workspace/hooks/useRuntimeFreshness", () => ({
  useRuntimeFreshness: () => true,
}));
vi.mock("../../api/adminServicesApi", () => ({
  adminServicesApi: { lifecycle: mocks.lifecycle },
}));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.permissions = ["service:manage:any"];
  mocks.runtime.mockReturnValue({
    isSuccess: true,
    data: { running: true },
    refetch: mocks.refetch,
  });
});
afterEach(cleanup);

it("uses the admin runtime endpoint and queues a single appropriate power action", async () => {
  const queued = vi.fn();
  mocks.lifecycle.mockResolvedValue({
    id: "stop",
    type: "STOP",
    status: "PENDING",
  });
  render(
    <ServiceLifecycleActions
      serviceId="service"
      installed
      active={false}
      onQueued={queued}
    />,
  );
  expect(mocks.runtime).toHaveBeenCalledWith("service", true, true);
  expect(
    screen.queryByRole("button", { name: "adminServices.lifecycle.start" }),
  ).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "adminServices.lifecycle.stop" }),
  );
  await waitFor(() => expect(queued).toHaveBeenCalledOnce());
  expect(mocks.lifecycle).toHaveBeenCalledWith("service", "stop");
});

it("keeps transitional status and refreshes runtime after a command finishes", async () => {
  const props = { serviceId: "service", installed: true, onQueued: vi.fn() };
  const view = render(
    <ServiceLifecycleActions
      {...props}
      active
      operation={{ type: "STOP", status: "RUNNING" }}
    />,
  );
  expect(screen.getByText("services.power.states.stopping")).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: "adminServices.lifecycle.stop" })
      .hasAttribute("disabled"),
  ).toBe(true);
  mocks.runtime.mockReturnValue({
    isSuccess: true,
    data: { running: false },
    refetch: mocks.refetch,
  });
  view.rerender(<ServiceLifecycleActions {...props} active={false} />);
  await waitFor(() => expect(mocks.refetch).toHaveBeenCalledOnce());
  expect(
    screen.getByRole("button", { name: "adminServices.lifecycle.start" }),
  ).toBeTruthy();
  expect(mocks.lifecycle).not.toHaveBeenCalled();
});

it("does not offer admin power controls or fetch metrics without management permission", () => {
  mocks.permissions = [];
  render(
    <ServiceLifecycleActions
      serviceId="service"
      installed
      active={false}
      onQueued={vi.fn()}
    />,
  );
  expect(mocks.runtime).toHaveBeenCalledWith("service", false, true);
  expect(screen.queryByRole("button")).toBeNull();
});
