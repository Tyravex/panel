import { describe, expect, it } from "vitest";
import { settingsAccessSection, settingsPath } from "../settingsNavigation";
import { canUseServiceSection } from "../../workspace/navigation/sectionPermission";
import { workspaceNavigationGroups } from "../../workspace/navigation/navigationGroups";
import { workspaceProfiles } from "../../workspace/profiles/workspaceProfiles";

describe("Personal service notification navigation", () => {
  it("grants personal notifications with service:view while keeping general service settings restricted", () => {
    const service = {
      id: "svc-a",
      name: "Service",
      access: {
        serviceId: "svc-a",
        ownerId: 99,
        isOwner: false,
        permissions: ["service:view" as const],
      },
    };
    expect(settingsAccessSection("notifications")).toBe("notifications");
    expect(canUseServiceSection(service, "notifications")).toBe(true);
    expect(canUseServiceSection(service, "settings")).toBe(false);
    expect(settingsPath("svc/a", "notifications")).toBe(
      "/services/svc%2Fa/configuration?tab=notifications",
    );
  });
  it.each(Object.values(workspaceProfiles))(
    "includes personal notifications once for $id services",
    (profile) => {
      expect(
        workspaceNavigationGroups(profile, false)
          .flatMap((group) => group.sections)
          .filter((section) => section === "notifications"),
      ).toHaveLength(1);
    },
  );
});
