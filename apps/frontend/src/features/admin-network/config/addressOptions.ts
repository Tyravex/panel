import type { AdminNetworkNode } from "@shared/types";

export const addressKinds = ["connection", "hostname", "ipv4", "ipv6"] as const;
export type AddressKind = (typeof addressKinds)[number];
export type AddressFilter = "all" | AddressKind;

export function parseAddressFilter(value: string | null): AddressFilter {
  return addressKinds.find((kind) => kind === value) ?? "all";
}

export function nodeAddress(node: AdminNetworkNode, kind: AddressKind) {
  return kind === "connection" ? node.connectionHost : node.endpoint?.[kind];
}

export const addressHelpKeys = {
  connection: "network.connectionHostHelp",
  hostname: "network.hostnameHelp",
  ipv4: "network.ipv4Help",
  ipv6: "network.ipv6Help",
} as const;
