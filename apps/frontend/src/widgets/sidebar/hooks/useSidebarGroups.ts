import { useContext } from "react";
import { SidebarGroupsContext } from "../model/sidebarGroups.context";

export const useSidebarGroups = () => useContext(SidebarGroupsContext);
