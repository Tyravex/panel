// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { matchRoutes } from "react-router-dom";
import { appRoutes } from "../routes";

describe("Modular route composition", () => {
  it.each([
    ["/admin/updates/agents", "/admin/updates/agents"],
    ["/admin/updates/agents/n1", "/admin/updates/agents/:id"],
    ["/admin/settings/maintenance/edit", "/admin/settings/maintenance/edit"],
    ["/admin/settings/alerts/edit", "/admin/settings/alerts/edit"],
    ["/admin/settings/security/login", "/admin/settings/security/login"],
    ["/admin/settings/security/sessions", "/admin/settings/security/sessions"],
    ["/admin/settings/security/mfa", "/admin/settings/security/mfa"],
    ["/admin/settings/security/accounts", "/admin/settings/security/accounts"],
    ["/admin/settings/system/resources", "/admin/settings/system/resources"],
    [
      "/admin/settings/system/resources/edit",
      "/admin/settings/system/resources/edit",
    ],
    ["/admin/settings/system/operations", "/admin/settings/system/operations"],
    [
      "/admin/settings/system/operations/edit",
      "/admin/settings/system/operations/edit",
    ],
    ["/admin/settings/system/mail/edit", "/admin/settings/system/mail/edit"],
    [
      "/admin/settings/system/backups/edit",
      "/admin/settings/system/backups/edit",
    ],
    [
      "/admin/settings/eggs/automatic-updates",
      "/admin/settings/eggs/automatic-updates",
    ],
    [
      "/admin/settings/users/default-role",
      "/admin/settings/users/default-role",
    ],
    [
      "/admin/settings/system/diagnostics",
      "/admin/settings/system/diagnostics",
    ],
    ["/admin/settings/personalization", "/admin/settings/personalization"],
    [
      "/admin/settings/personalization/branding",
      "/admin/settings/personalization/branding",
    ],
    [
      "/admin/settings/personalization/themes",
      "/admin/settings/personalization/themes",
    ],
    ["/admin/themes", "/admin/themes"],
    ["/admin/artwork/new", "/admin/artwork/new"],
    ["/admin/artwork/a1/edit", "/admin/artwork/:id/edit"],
    ["/admin/domains", "/admin/domains"],
    ["/admin/network", "/admin/network"],
    ["/admin/network/overview", "/admin/network/overview"],
    ["/admin/network/addresses", "/admin/network/addresses"],
    ["/admin/network/ports", "/admin/network/ports"],
    ["/admin/network/domains", "/admin/network/domains"],
    ["/admin/network/diagnostics", "/admin/network/diagnostics"],
    ["/admin/locations", "/admin/locations"],
    ["/admin/regions", "/admin/regions"],
    ["/admin/services/s1/domains", "/admin/services/:id/domains"],
    ["/services/s1/domains", "/services/:id/domains"],
    ["/admin/services/new", "/admin/services/new"],
    ["/admin/services/s1/edit", "/admin/services/:id/edit"],
    ["/admin/services/s1/owner", "/admin/services/:id/owner"],
    ["/admin/services/s1/installation", "/admin/services/:id/installation"],
    ["/admin/eggs/import", "/admin/eggs/import"],
    ["/admin/eggs/repositories/new", "/admin/eggs/repositories/new"],
    ["/admin/eggs/repositories/r1/edit", "/admin/eggs/repositories/:id/edit"],
    ["/admin/eggs/e1/edit", "/admin/eggs/:id/edit"],
    ["/admin/roles/compare", "/admin/roles/compare"],
    ["/admin/users/42/roles", "/admin/users/:id/roles"],
    ["/admin/nodes/new", "/admin/nodes/new"],
    ["/services/s1", "/services/:id"],
  ])(
    "resolves %s without shadowing it with a dynamic route",
    (url, expected) => {
      const matches = matchRoutes(appRoutes, url)!;
      expect(matches[matches.length - 1].route.path).toBe(expected);
    },
  );
});
