import { describe, expect, it } from "vitest";
import { operationKinds, readOperationFilters } from "../operationFilters";

describe("System operation URL filters", () => {
  it("parses an exact task type, status and page without accepting arbitrary query data", () => {
    expect(
      readOperationFilters(
        new URLSearchParams(
          "kind=BACKUP_VERIFY&status=FAILED&page=3&userId=99",
        ),
      ),
    ).toEqual({
      view: "history",
      query: { kind: "BACKUP_VERIFY", status: "FAILED", page: 3 },
    });
  });
  it.each(["page=0", "page=-1", "page=1.5", "page=10001", "page=garbage"])(
    "normalizes malformed pagination: %s",
    (value) => {
      expect(readOperationFilters(new URLSearchParams(value)).query.page).toBe(
        1,
      );
    },
  );
  it("does not forward unsupported kinds or statuses", () => {
    expect(
      readOperationFilters(new URLSearchParams("kind=SECRET&status=DELETED")),
    ).toEqual({
      view: "history",
      query: { kind: "all", status: "all", page: 1 },
    });
  });
  it("opens contextual backup and mail action views with an overridable history filter", () => {
    expect(
      readOperationFilters(new URLSearchParams("view=backups")).query.kind,
    ).toBe("PANEL_BACKUP");
    expect(
      readOperationFilters(new URLSearchParams("view=mail")).query.kind,
    ).toBe("MAIL_TEST");
    expect(
      readOperationFilters(new URLSearchParams("view=backups&kind=all")).query
        .kind,
    ).toBe("all");
  });
  it("exposes exactly the operation families readable by the current account", () => {
    expect(operationKinds([])).toEqual([]);
    expect(operationKinds(["backup:create", "system:manage"])).toEqual([]);
    expect(operationKinds(["backup:read"])).toEqual([
      "PANEL_BACKUP",
      "BACKUP_VERIFY",
    ]);
    expect(operationKinds(["mail:read"])).toEqual([
      "ACCOUNT_RECOVERY",
      "EMAIL_VERIFY",
      "MAIL_TEST",
      "NOTIFICATION_EMAIL",
    ]);
    expect(operationKinds(["system:read"])).toEqual(["SYSTEM_ALERT"]);
  });
});
