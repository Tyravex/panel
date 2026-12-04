import { describe, expect, it } from "vitest";
import { filterPlayers } from "../players/playerFilters";
import { minecraftMotdSegments } from "../presentation/minecraftMotd";
const players = [
  {
    name: "Alex",
    uuid: "uuid",
    online: true,
    whitelisted: true,
    banned: false,
    operator: false,
  },
  {
    name: "Steve",
    uuid: null,
    online: false,
    whitelisted: false,
    banned: true,
    operator: true,
  },
];
describe("Minecraft player filters", () => {
  it("combines status and search without treating an unknown live state as online", () => {
    expect(
      filterPlayers(players, "online", "alex").map((player) => player.name),
    ).toEqual(["Alex"]);
    expect(filterPlayers(players, "known", "")).toHaveLength(1);
    expect(filterPlayers(players, "banned", "")).toHaveLength(1);
    expect(filterPlayers(players, "op", "steve")).toHaveLength(1);
    expect(filterPlayers(players, "whitelist", "steve")).toHaveLength(0);
  });
});
describe("Minecraft server list preview", () => {
  it("renders legacy colors and line breaks as text, without interpreting markup", () => {
    expect(minecraftMotdSegments("§aHello§l world§r\n<img src=x>")).toEqual([
      { text: "Hello", color: "#55ff55", bold: false, italic: false },
      { text: " world", color: "#55ff55", bold: true, italic: false },
      { text: "\n<img src=x>", color: "#ffffff", bold: false, italic: false },
    ]);
  });
  it("preserves italics and does not decode literal escapes a second time", () => {
    expect(minecraftMotdSegments("§oOne\\nTwo§r!")).toEqual([
      { text: "One\\nTwo", color: "#ffffff", bold: false, italic: true },
      { text: "!", color: "#ffffff", bold: false, italic: false },
    ]);
  });
});
