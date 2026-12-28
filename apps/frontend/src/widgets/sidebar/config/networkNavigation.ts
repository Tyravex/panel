import {
  ClipboardCheck,
  EthernetPort,
  Gauge,
  Globe,
  Router,
} from "lucide-react";
import {
  NETWORK_READ_PERMISSIONS,
  networkPath,
} from "@/features/admin-network/config/networkNavigation";
import type { SidebarItem } from "./navigation.types";

export const networkSidebarItems: SidebarItem[] = [
  {
    path: networkPath("addresses"),
    label: "Addresses",
    labelKey: "network.admin.tabs.addresses",
    icon: Router,
    permission: ["node:read", "network:read"],
    end: true,
  },
  {
    path: networkPath("ports"),
    label: "Ports",
    labelKey: "network.admin.tabs.ports",
    icon: EthernetPort,
    permission: ["node:read", "network:read"],
    end: true,
  },
  {
    path: networkPath("domains"),
    label: "Domains and subdomains",
    labelKey: "network.admin.tabs.domains",
    icon: Globe,
    permission: "domain:read",
    end: true,
  },
  {
    path: networkPath("diagnostics"),
    label: "Diagnostics",
    labelKey: "network.admin.tabs.diagnostics",
    icon: ClipboardCheck,
    permission: ["node:read", "network:read"],
    end: true,
  },
  {
    path: networkPath("overview"),
    label: "Overview",
    labelKey: "network.admin.tabs.overview",
    icon: Gauge,
    permission: NETWORK_READ_PERMISSIONS,
    permissionMatch: "any",
    end: true,
  },
];
