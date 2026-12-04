import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import type { BotIdentityMetadata } from "@shared/types";
import {
  botIdentityPollInterval,
  invalidateBotIdentityQueries,
  visibleBotIdentity,
} from "../hooks/botIdentityQueryPolicy";

const ready: BotIdentityMetadata = {
  status: "READY",
  avatarVersion: "v1",
  name: "Bot",
  observedAt: new Date(1000).toISOString(),
};
describe("Bot identity polling and disclosure policy", () => {
  it("polls cold pending every two seconds and backs off transport outages", () => {
    expect(
      botIdentityPollInterval(
        { status: "PENDING", avatarVersion: null, refreshing: true },
        null,
      ),
    ).toBe(2000);
    expect(
      botIdentityPollInterval(
        { ...ready, refreshing: true },
        new Error("offline"),
      ),
    ).toBe(30_000);
    expect(botIdentityPollInterval(ready, null)).toBe(300_000);
  });
  it.each([401, 403, 404, 405, 410, 501])(
    "stops polling and suppresses old metadata after HTTP %s",
    (status) => {
      const error = { response: { status } };
      expect(
        botIdentityPollInterval({ ...ready, refreshing: true }, error),
      ).toBe(false);
      expect(visibleBotIdentity(ready, error, 1000, 1001)).toBeUndefined();
    },
  );
  it("never renews the avatar lifetime because stale metadata was received again", () => {
    const stale = { ...ready, stale: true };
    expect(
      visibleBotIdentity(stale, null, 800_000, 900_999)?.avatarVersion,
    ).toBe("v1");
    expect(
      visibleBotIdentity(stale, new Error("offline"), 800_000, 901_000)
        ?.avatarVersion,
    ).toBeNull();
    expect(
      visibleBotIdentity(
        { ...ready, observedAt: "invalid" },
        null,
        1000,
        901_000,
      )?.avatarVersion,
    ).toBeNull();
  });
  it("resets only matching service identities in all sessions after a source mutation", async () => {
    const client = new QueryClient();
    const first = ["bot-identity", 7, 1, "one", "auto", ""],
      blob = ["bot-avatar", 7, 2, "one", "file", "TOKEN", "v1"],
      otherService = ["bot-identity", 7, 1, "two", "auto", ""],
      unrelated = ["service", "one"];
    for (const key of [first, blob, otherService, unrelated])
      client.setQueryData(key, ready);
    await invalidateBotIdentityQueries(client, "one");
    expect(client.getQueryData(first)).toBeUndefined();
    expect(client.getQueryData(blob)).toBeUndefined();
    expect(client.getQueryData(otherService)).toEqual(ready);
    expect(client.getQueryData(unrelated)).toEqual(ready);
    client.clear();
  });
});
