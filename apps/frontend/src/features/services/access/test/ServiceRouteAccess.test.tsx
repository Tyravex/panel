// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ServicePermission } from "@shared/types";
import type {
  ServiceSection,
  WorkspaceService,
} from "../../workspace/service-workspace.types";
import { ServiceRouteAccess } from "../ServiceRouteAccess";
import {
  isServiceSectionReadOnly,
  canUseServiceSection,
} from "../../workspace/navigation/sectionPermission";

const mock = vi.hoisted(() => ({
  details: {} as Record<string, unknown>,
  mounted: vi.fn(),
}));
vi.mock("../../hooks/useServiceDetails", () => ({
  useServiceDetails: () => mock.details,
}));
vi.mock("../../workspace/layout/ServiceWorkspacePageShell", () => ({
  ServiceWorkspacePageShell: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
const service: WorkspaceService = {
  id: "s1",
  name: "Private service",
  access: {
    serviceId: "s1",
    ownerId: 1,
    isOwner: false,
    permissions: ["service:view"],
  },
};
beforeEach(() => {
  mock.mounted.mockReset();
  mock.details = { service, showError: false };
});
afterEach(cleanup);
function ProtectedChild() {
  mock.mounted();
  return <div>protected content</div>;
}
function view(section: ServiceSection, permission?: ServicePermission) {
  return render(
    <MemoryRouter>
      <ServiceRouteAccess section={section} permission={permission}>
        <ProtectedChild />
      </ServiceRouteAccess>
    </MemoryRouter>,
  );
}

it.each<ServiceSection>([
  "files",
  "backups",
  "schedules",
  "environment",
  "software",
  "members",
  "databases",
  "operations",
  "sftp",
  "settings",
  "network",
  "domains",
  "appearance",
  "worlds",
  "players",
  "minecraft-config",
  "minecraft-identity",
  "minecraft-diagnostics",
  "minecraft-extensions",
])("does not mount or query the denied %s module", (section) => {
  view(section);
  expect(screen.getByText("services.access.denied.title")).toBeTruthy();
  expect(mock.mounted).not.toHaveBeenCalled();
});

it("keeps read access distinct from permission to change software", () => {
  mock.details.service = {
    ...service,
    access: {
      ...service.access,
      permissions: ["service:view", "service:software:view"],
    },
  };
  view("software");
  expect(screen.getByText("services.access.readOnly.title")).toBeTruthy();
  expect(screen.getByText("protected content")).toBeTruthy();
});

it("blocks a direct change URL even when software can be viewed", () => {
  mock.details.service = {
    ...service,
    access: {
      ...service.access,
      permissions: ["service:view", "service:software:view"],
    },
  };
  view("software", "service:software:manage");
  expect(mock.mounted).not.toHaveBeenCalled();
});

it("does not trust stale cached details after a 403", () => {
  mock.details = { service, isForbidden: true, showError: true };
  view("overview");
  expect(screen.queryByText("Private service")).toBeNull();
  expect(mock.mounted).not.toHaveBeenCalled();
  expect(screen.getByRole("link").getAttribute("href")).toBe("/dashboard");
});

it("shows loading without mounting a protected module", () => {
  mock.details = {};
  view("files");
  expect(screen.getByRole("status").textContent).toBe("common.loading");
  expect(mock.mounted).not.toHaveBeenCalled();
});

it("does not mark an owner as read-only and requires explicit Minecraft read access for members", () => {
  const owner = { ...service, access: { ...service.access!, isOwner: true } };
  expect(isServiceSectionReadOnly(owner, "backups")).toBe(false);
  expect(canUseServiceSection(service, "minecraft-config")).toBe(false);
  expect(isServiceSectionReadOnly(service, "minecraft-config")).toBe(true);
});
