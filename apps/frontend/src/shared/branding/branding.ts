import { createContext, useContext } from "react";
import { DEFAULT_PANEL_BRANDING, type PanelBranding } from "@shared/types";

export const defaultBranding = DEFAULT_PANEL_BRANDING;

export const PANEL_BRANDING_QUERY_KEY = ["panel-branding"] as const;
export const PanelBrandingContext =
  createContext<PanelBranding>(defaultBranding);
export const usePanelBranding = () => useContext(PanelBrandingContext);
