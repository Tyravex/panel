import type { LocationRecord, NodeRecord, RegionRecord } from "@shared/types";
import type { TFunction } from "i18next";
export type LocationGroup = {
  key: string;
  location: LocationRecord | null;
  nodes: NodeRecord[];
};

export type RegionGroup = {
  key: string;
  region: RegionRecord | null;
  locations: LocationGroup[];
  count: number;
};

export function groupNodes(
  visibleNodes: NodeRecord[],
  regionById: Map<string, RegionRecord>,
  locationById: Map<string, LocationRecord>,
  t: TFunction,
  locale: string,
): RegionGroup[] {
  const result = new Map<
    string,
    {
      region: RegionRecord | null;
      locations: Map<string, LocationGroup>;
      count: number;
    }
  >();

  for (const node of visibleNodes) {
    const region = node.regionId
      ? (regionById.get(node.regionId) ?? null)
      : null;

    const location = node.locationId
      ? (locationById.get(node.locationId) ?? null)
      : null;

    const regionKey = region ? `r:${region.id}` : "r:unassigned";

    // A location with an inconsistent region assignment is kept
    // in the unassigned bucket rather than displayed incorrectly.
    const validLocation =
      location && region && location.regionId === region.id ? location : null;

    const locationKey = validLocation
      ? `l:${regionKey}:${validLocation.id}`
      : `l:${regionKey}:unassigned`;

    if (!result.has(regionKey)) {
      result.set(regionKey, {
        region,
        locations: new Map(),
        count: 0,
      });
    }

    const group = result.get(regionKey)!;
    group.count += 1;

    if (!group.locations.has(locationKey)) {
      group.locations.set(locationKey, {
        key: locationKey,
        location: validLocation,
        nodes: [],
      });
    }

    group.locations.get(locationKey)!.nodes.push(node);
  }

  return [...result.entries()]
    .map(([key, value]) => ({
      key,
      region: value.region,
      locations: [...value.locations.values()].sort((a, b) =>
        (
          a.location?.name ?? t("adminNodes.grouping.unassignedLocation")
        ).localeCompare(
          b.location?.name ?? t("adminNodes.grouping.unassignedLocation"),
          locale,
        ),
      ),
      count: value.count,
    }))
    .sort((a, b) =>
      (
        a.region?.name ?? t("adminNodes.grouping.unassignedRegion")
      ).localeCompare(
        b.region?.name ?? t("adminNodes.grouping.unassignedRegion"),
        locale,
      ),
    );
}
