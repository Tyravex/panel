import { describe, expect, it } from "vitest";
import {
  AUDIT_ACTIONS,
  auditTone,
  canonicalAuditAction,
  type AuditEntry,
} from "@shared/types";
import {
  actorName,
  targetName,
  targetLink,
  auditChanges,
  dateBoundary,
  localDate,
} from "../lib/auditPresentation";
import en from "@/shared/i18n/locales/en/adminAudit.json";
import pl from "@/shared/i18n/locales/pl/adminAudit.json";

const entry = {
  actorId: null,
  actor: null,
  actorSnapshot: { id: 7, username: "Original" },
  targetSnapshot: { name: "Minecraft" },
  targetType: "SERVICE",
  targetId: "service / 7",
  metadata: null,
} as AuditEntry;
describe("Audit presentation contract", () => {
  it("uses recorded names after accounts or objects are removed", () => {
    expect(actorName(entry)).toBe("Original");
    expect(targetName(entry)).toBe("Minecraft");
    expect(actorName({ ...entry, actorSnapshot: null })).toBeNull();
  });
  it("gates object links by the owning route permission and encodes identifiers", () => {
    expect(targetLink(entry, ["audit:read"])).toBeNull();
    expect(targetLink(entry, ["service:read:any"])).toBe(
      "/admin/services/service%20%2F%207",
    );
  });
  it("shows only recorded changes and leaves rows without comparisons alone", () => {
    expect(
      auditChanges({
        previous: { name: "Before", enabled: true },
        next: { name: "After", enabled: true },
      }),
    ).toEqual([{ field: "name", before: "Before", after: "After" }]);
    expect(auditChanges({ name: "After" })).toEqual([]);
  });
  it("round-trips local dates and uses the next local midnight as the exclusive end", () => {
    expect(localDate(dateBoundary("2026-11-26"))).toBe("2026-11-26");
    expect(localDate(dateBoundary("2026-11-26", true))).toBe("2026-11-27");
    expect(localDate("invalid")).toBe("");
  });
  it("has Polish and English labels for every action and canonicalizes legacy plugin events", () => {
    for (const item of AUDIT_ACTIONS)
      for (const resource of [en, pl])
        expect(resource.adminAudit.actions).toHaveProperty(item.action);
    expect(canonicalAuditAction("plugin.uninstalled")).toBe(
      "PLUGIN_UNINSTALLED",
    );
    expect(auditTone("plugin.uninstalled")).toBe("delete");
    expect(auditTone("USER_DISABLED")).toBe("warning");
    expect(auditTone("ROLE_ASSIGNED")).toBe("create");
  });
});
