import { Map, MapPinHouse } from "lucide-react";
import type { SidebarItem } from "./navigation";

export const geographySidebarItems: SidebarItem[] = [
  {
    path: "/admin/locations",
    label: "Locations",
    icon: MapPinHouse,
    permission: "location:manage",
  },
  {
    path: "/admin/regions",
    label: "Regions",
    icon: Map,
    permission: "region:manage",
  },
];
