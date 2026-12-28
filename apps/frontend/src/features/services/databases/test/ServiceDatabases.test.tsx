import { MemoryRouter } from "react-router-dom";
// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ServicePermission } from "@shared/types";
import { ServiceDatabases } from "../ServiceDatabases";
import { ServiceAccessContext } from "../../access/ServiceAccessContext";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  t: (key: string) => key,
  auth: {
    user: { id: 7, permissions: ["service:manage:any"] },
    sessionVersion: 1,
  },
  grants: [
    "service:view",
    "service:databases:view",
    "service:databases:credentials",
  ],
}));
vi.mock("@/shared/api/client", () => ({
  api: { get: mocks.get, post: mocks.post },
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: mocks.t }) }));
vi.mock("@/shared/session/model/auth.store", () => ({
  useAuthStore: (select: (state: typeof mocks.auth) => unknown) =>
    select(mocks.auth),
}));
vi.mock("@/shared/privacy/ui/PrivateValue", () => ({
  PrivateValue: ({ value }: { value: string }) => <span>{value}</span>,
}));

const originalGrants = [
  "service:view",
  "service:databases:view",
  "service:databases:credentials",
];
const secret = {
  username: "test-user",
  password: "old-scope-password",
  database: "test-db",
};
const overview = (id: string) => ({
  state: "ready",
  policy: { databaseLimit: 5, userLimit: 5, allowedEngines: ["postgresql"] },
  hosts: [],
  databases: [
    {
      id: "database",
      name: `${id} database`,
      databaseName: "test-db",
      hostname: "database.example.test",
      port: 5432,
      engine: "postgresql",
      status: "ACTIVE",
      users: [
        {
          id: "database-user",
          username: "test-user",
          status: "ACTIVE",
          grant: "read",
          hasCredentials: true,
        },
      ],
    },
  ],
  diskQuotaEnforced: false,
});
function tree(id = "service-a", admin = false, permissions = originalGrants) {
  return (
    <MemoryRouter>
      <ServiceAccessContext.Provider
        value={{
          id,
          name: id,
          access: {
            serviceId: id,
            ownerId: 1,
            isOwner: false,
            permissions: permissions as ServicePermission[],
          },
        }}
      >
        <ServiceDatabases serviceId={id} admin={admin} selectedId="database" />
      </ServiceAccessContext.Provider>
    </MemoryRouter>
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth = {
    user: { id: 7, permissions: ["service:manage:any"] },
    sessionVersion: 1,
  };
  mocks.grants = [...originalGrants];
  mocks.get.mockImplementation(async (path: string) => {
    const id = path.split("/services/")[1]?.split("/")[0] ?? "service-a";
    return {
      data: path.endsWith("/databases")
        ? overview(id)
        : {
            access: {
              serviceId: id,
              ownerId: 1,
              isOwner: false,
              permissions: [...mocks.grants],
            },
          },
    };
  });
  mocks.post.mockResolvedValue({ data: secret });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Database credential scope isolation", () => {
  it("aborts an unfinished access check on unmount without requesting the overview", async () => {
    let finish!: (value: {
      data: { access: { permissions: string[] } };
    }) => void;
    mocks.get.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const page = render(tree());
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(1));
    const signal = mocks.get.mock.calls[0][1].signal as AbortSignal;
    expect(signal.aborted).toBe(false);
    page.unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => {
      finish({ data: { access: { permissions: [...originalGrants] } } });
    });
    expect(mocks.get).toHaveBeenCalledTimes(1);
  });
  it.each(["service", "actor", "session", "admin", "global grants"])(
    "discards a credential response that finishes after %s changes",
    async (change) => {
      let finish!: (value: { data: typeof secret }) => void;
      mocks.post.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      const page = render(tree());
      await openUsers();
      fireEvent.click(
        await screen.findByRole("button", { name: "serviceDatabases.reveal" }),
      );
      expect(mocks.post).toHaveBeenCalledTimes(1);
      if (change === "actor") mocks.auth.user.id = 8;
      if (change === "session") mocks.auth.sessionVersion++;
      if (change === "global grants") mocks.auth.user.permissions = [];
      page.rerender(
        tree(
          change === "service" ? "service-b" : "service-a",
          change === "admin",
        ),
      );
      await screen.findByText(
        change === "service" ? "service-b database" : "service-a database",
      );
      await act(async () => {
        finish({ data: secret });
      });
      expect(screen.queryByText(secret.password)).toBeNull();
    },
  );
  it("discards a late reveal when the current per-service credential grant is removed", async () => {
    let finish!: (value: { data: typeof secret }) => void;
    mocks.post.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const page = render(tree());
    await openUsers();
    fireEvent.click(
      await screen.findByRole("button", { name: "serviceDatabases.reveal" }),
    );
    page.rerender(
      tree("service-a", false, ["service:view", "service:databases:view"]),
    );
    await screen.findByText("service-a database");
    await act(async () => {
      finish({ data: secret });
    });
    expect(screen.queryByText(secret.password)).toBeNull();
    expect(
      screen.queryByRole("button", { name: "serviceDatabases.reveal" }),
    ).toBeNull();
  });
  it("revalidates server grants after reveal and does not commit a now-forbidden password", async () => {
    let finish!: (value: { data: typeof secret }) => void;
    mocks.post.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    render(tree());
    await openUsers();
    fireEvent.click(
      await screen.findByRole("button", { name: "serviceDatabases.reveal" }),
    );
    mocks.grants = ["service:view", "service:databases:view"];
    await act(async () => {
      finish({ data: secret });
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "serviceDatabases.reveal" }),
      ).toBeNull(),
    );
    expect(screen.queryByText(secret.password)).toBeNull();
  });
  it("clears an already displayed password immediately when credential access is removed", async () => {
    const page = render(tree());
    await openUsers();
    fireEvent.click(
      await screen.findByRole("button", { name: "serviceDatabases.reveal" }),
    );
    await screen.findByText(secret.password);
    page.rerender(
      tree("service-a", false, ["service:view", "service:databases:view"]),
    );
    expect(screen.queryByText(secret.password)).toBeNull();
  });
  it("preserves the thirty-second display limit for an authorized password", async () => {
    render(tree());
    await openUsers();
    const reveal = await screen.findByRole("button", {
      name: "serviceDatabases.reveal",
    });
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(reveal);
    });
    expect(screen.getByText(secret.password)).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30001);
    });
    expect(screen.queryByText(secret.password)).toBeNull();
  });
  it("does not commit an older overview after navigation to a different service", async () => {
    let finish!: (value: { data: ReturnType<typeof overview> }) => void;
    mocks.get
      .mockImplementationOnce(async () => ({
        data: { access: { permissions: [...originalGrants] } },
      }))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
    const page = render(tree());
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
    page.rerender(tree("service-b"));
    await screen.findByText("service-b database");
    await act(async () => {
      finish({ data: overview("service-a") });
    });
    expect(screen.queryByText("service-a database")).toBeNull();
    expect(screen.getByText("service-b database")).toBeTruthy();
  });
});

async function openUsers() {
  fireEvent.click(
    await screen.findByRole("button", {
      name: "serviceDatabases.workspace.tabs.users",
    }),
  );
}
