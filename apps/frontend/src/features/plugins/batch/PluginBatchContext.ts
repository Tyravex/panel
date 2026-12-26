import { createContext, useContext } from "react";
import type { PluginBatchTarget } from "./model/types";
export interface PluginBatchContextValue {
  targets: PluginBatchTarget[];
  selected: PluginBatchTarget[];
  canManage: boolean;
  busy: boolean;
  toggle(target: PluginBatchTarget): void;
  selectAll(): void;
  clear(): void;
  open(action: "install" | "update"): void;
}
export const PluginBatchContext = createContext<PluginBatchContextValue | null>(
  null,
);
export const usePluginBatch = () => useContext(PluginBatchContext);
