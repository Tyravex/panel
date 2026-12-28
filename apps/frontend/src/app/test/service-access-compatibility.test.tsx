// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { ServiceAccessContext as LegacyContext } from "@/features/services/access/ServiceAccessContext";
import {
  ServiceAccessContext as EntityContext,
  useServicePermission,
} from "@/entities/service/model/ServiceAccessContext";
import type { WorkspaceService } from "@/entities/service/model/types";

afterEach(cleanup);

it("keeps both legacy Vite URLs available with the same context and permission hook", () => {
  const entries = import.meta.glob<{
    ServiceAccessContext: typeof EntityContext;
    useServicePermission: typeof useServicePermission;
  }>("../../features/services/access/ServiceAccessContext.{ts,tsx}", { eager: true });
  expect(Object.keys(entries)).toHaveLength(2);
  for (const entry of Object.values(entries)) {
    expect(entry.ServiceAccessContext).toBe(EntityContext);
    expect(entry.useServicePermission).toBe(useServicePermission);
  }
});

it("keeps entity consumers constrained by grants from the legacy workspace provider", () => {
  function Consumer() {
    return (
      <p>
        {useServicePermission("service:files:write") ? "allowed" : "denied"}
      </p>
    );
  }
  const service = {
    id: "test",
    name: "Service",
    access: { isOwner: false, permissions: ["service:view"] },
  } as WorkspaceService;
  const view = render(
    <LegacyContext.Provider value={service}>
      <Consumer />
    </LegacyContext.Provider>,
  );
  expect(screen.getByText("denied")).toBeTruthy();
  view.rerender(
    <LegacyContext.Provider
      value={{
        ...service,
        access: {
          ...service.access!,
          permissions: ["service:view", "service:files:write"],
        },
      }}
    >
      <Consumer />
    </LegacyContext.Provider>,
  );
  expect(screen.getByText("allowed")).toBeTruthy();
});
