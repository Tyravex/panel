import { describe, expect, it } from "vitest";
import { marketplaceState, publicationState } from "../marketplaceState";

describe("marketplace availability", () => {
  const ready = {
    known: true,
    available: true,
    compatible: true,
    version: "0.4.0",
  };
  it("does not claim availability before the host inventory is verified", () => {
    expect(marketplaceState({ ...ready, known: false, verificationFailed: true })).toBe("verification_failed");
    expect(marketplaceState({ ...ready, known: false })).toBe("unknown");
    expect(marketplaceState({ ...ready, available: false })).toBe(
      "unavailable",
    );
    expect(marketplaceState({ ...ready, compatible: false })).toBe(
      "incompatible",
    );
    expect(marketplaceState(ready)).toBe("available");
  });
  it("offers an update only when an actually available version is newer", () => {
    expect(
      marketplaceState({
        ...ready,
        installed: { status: "INSTALLED", version: "0.3.0" },
      }),
    ).toBe("update");
    expect(
      marketplaceState({
        ...ready,
        installed: { status: "DISABLED", version: "0.4.0" },
      }),
    ).toBe("disabled");
    expect(
      marketplaceState({
        ...ready,
        installed: { status: "INSTALLED", version: "0.5.0" },
      }),
    ).toBe("installed");
    expect(
      marketplaceState({
        ...ready,
        installed: { status: "UPDATING", version: "0.3.0" },
      }),
    ).toBe("busy");
    expect(
      marketplaceState({
        ...ready,
        installed: { status: "FAILED", version: "0.3.0" },
      }),
    ).toBe("failed");
  });
  it("distinguishes a missing publication from a failed publication lookup", () => {
    expect(publicationState(null, true)).toBe("unpublished");
    expect(publicationState(null, false)).toBe("unverified");
    expect(publicationState("0.4.0", true)).toBe("published");
    expect(publicationState("0.4.0", false)).toBe("unverified");
  });
});
