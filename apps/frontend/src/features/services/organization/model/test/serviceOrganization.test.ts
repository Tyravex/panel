import { expect, it } from "vitest";
import { defaultServiceOrganization, type ServiceSummary } from "@shared/types";
import {
  filterServices,
  materializeOrder,
  moveService,
  orderedServices,
  serviceSections,
} from "../serviceOrganization";
const service = (
  id: string,
  name: string,
  date = "2026-01-01",
): ServiceSummary => ({
  id,
  name,
  createdAt: date,
  updatedAt: date,
  connectionAddress: `${id}.example.invalid:25565`,
  userId: 7,
  categoryId: "game",
  category: { key: "minecraft", name: "Minecraft" },
  installStatus: "INSTALLED",
  memoryMb: 512,
  cpuPercent: 50,
  diskMb: 1024,
  egg: null,
});
const services = [
  service("one", "Bot 10"),
  service("two", "Bot 2", "2026-02-01"),
  service("three", "Alpha", "2026-03-01"),
];
it("sorts names naturally and dates consistently without using changing telemetry", () => {
  const data = defaultServiceOrganization().data;
  data.preferences.sort = "name-asc";
  expect(
    orderedServices(services, data, "en").map((value) => value.id),
  ).toEqual(["three", "two", "one"]);
  data.preferences.sort = "newest";
  expect(
    orderedServices(services, data, "en").map((value) => value.id),
  ).toEqual(["three", "two", "one"]);
});
it("moves a service without duplicates and keeps ungrouped services accessible", () => {
  const data = defaultServiceOrganization().data;
  data.groups = [
    {
      id: "production",
      name: "Production",
      color: "blue",
      collapsed: false,
      serviceIds: ["one"],
    },
    {
      id: "test",
      name: "Test",
      color: "gray",
      collapsed: false,
      serviceIds: [],
    },
  ];
  const next = moveService(
    materializeOrder(data, services),
    "one",
    "test",
    "two",
  );
  expect(next.groups.map((group) => group.serviceIds)).toEqual([[], ["one"]]);
  expect(next.order).toEqual(["one", "two", "three"]);
  expect(
    serviceSections(services, next).map((section) =>
      section.services.map((value) => value.id),
    ),
  ).toEqual([[], ["one"], ["two", "three"]]);
  expect(
    moveService(next, "one", null).groups.every(
      (group) => !group.serviceIds.includes("one"),
    ),
  ).toBe(true);
});
it("searches names, IDs and assigned addresses while combining favorites and ownership filters", () => {
  const data = defaultServiceOrganization().data;
  expect(
    filterServices(services, data, "  ONE.example ", 7, []).map(
      (value) => value.id,
    ),
  ).toEqual(["one"]);
  data.preferences.favoritesOnly = true;
  expect(
    filterServices(services, data, "bot", 7, ["two"]).map((value) => value.id),
  ).toEqual(["two"]);
  data.preferences.ownership = "shared";
  expect(filterServices(services, data, "", 7, ["two"])).toEqual([]);
});
it("filters installation status from authoritative service data", () => {
  const data = defaultServiceOrganization().data;
  data.preferences.status = "failed";
  expect(
    filterServices(
      [...services, { ...services[0], id: "failed", installStatus: "FAILED" }],
      data,
      "",
      7,
      [],
    ).map((value) => value.id),
  ).toEqual(["failed"]);
});
it("prunes unavailable IDs while preserving all services outside the current category", () => {
  const data = defaultServiceOrganization().data;
  data.groups = [
    {
      id: "mixed",
      name: "Mixed",
      color: "blue",
      collapsed: false,
      serviceIds: ["one", "revoked"],
    },
  ];
  data.order = ["revoked", "one"];
  const next = materializeOrder(data, services);
  expect(next.order).toEqual(["one", "two", "three"]);
  expect(next.groups[0].serviceIds).toEqual(["one"]);
});

it("starts manual moves from the current sorted view instead of an older custom order", () => {
  const data = defaultServiceOrganization().data;
  data.order = ["one", "two", "three"];
  data.preferences.sort = "name-asc";
  const baseline = materializeOrder(data, orderedServices(services, data, "en"));
  expect(baseline.order).toEqual(["three", "two", "one"]);
  const moved = moveService(baseline, "one", null, "two");
  expect(orderedServices(services, moved, "en").map(service => service.id)).toEqual(["three", "one", "two"]);
});
