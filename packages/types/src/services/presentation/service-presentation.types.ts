export type ServiceWebLinkKind = "panel" | "website" | "map";
export interface ServiceWebLink {
  kind: ServiceWebLinkKind;
  url: string;
}
export interface ServicePresentationInput {
  links: ServiceWebLink[];
  expectedUpdatedAt: string;
}
export interface ServicePresentationResult {
  id: string;
  links: ServiceWebLink[];
  updatedAt: string;
}
