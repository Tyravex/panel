export type DomainState =
  | "PENDING"
  | "VERIFYING"
  | "ACTIVE"
  | "ERROR"
  | "REMOVING"
  | "RELEASED";
export interface DomainSettingsInput {
  enabled: boolean;
  allowCustom: boolean;
  managedLimit: number;
  customLimit: number;
  cooldownDays: number;
  reservedPrefixes: string[];
}
export interface DomainZoneInput {
  hostname: string;
  provider: "MANUAL" | "CLOUDFLARE";
  providerZoneId: string | null;
  enabled: boolean;
  userSelectable: boolean;
  automatic: boolean;
  allowedEggKeys?: string[];
}
export interface DomainZone extends DomainZoneInput {
  id: string;
}
export interface DomainRecord {
  type: "A" | "AAAA" | "SRV" | "TXT";
  name: string;
  content: string;
  port?: number;
  target?: string;
}
export interface ServiceDomainView {
  id: string;
  hostname: string;
  alias: string;
  kind: "MANAGED" | "CUSTOM";
  status: DomainState;
  errorCode: string | null;
  verifiedAt: string | null;
  checkedAt: string | null;
  records: DomainRecord[];
  connection: string;
  isPrimary: boolean;
}
export interface ServiceDomainsView {
  serviceId: string;
  serviceName: string;
  enabled: boolean;
  allowCustom: boolean;
  limits: { managed: number; custom: number };
  zones: { id: string; hostname: string }[];
  domains: ServiceDomainView[];
  endpoint: { hostname: string; port: number } | null;
}
export type AddServiceDomain =
  | { kind: "MANAGED"; zoneId: string; prefix: string; alias?: string }
  | { kind: "CUSTOM"; hostname: string; alias?: string };
export interface NodeDomainEndpointInput {
  hostname: string;
  ipv4: string | null;
  ipv6: string | null;
}
export interface DomainAdministrationView {
  settings: DomainSettingsInput;
  zones: DomainZone[];
  providerConfigured: boolean;
  eggs?: { key: string; name: string; category: string }[];
  nodes: {
    id: string;
    name: string;
    endpoint: NodeDomainEndpointInput | null;
  }[];
}
export interface ServiceDomainEntitlements {
  managedLimit: number;
  customLimit: number;
  allowCustom: boolean;
  allowedZoneIds: string[];
}
export interface ServiceDomainEntitlementsView {
  inherited: boolean;
  policy: ServiceDomainEntitlements;
  zones: { id: string; hostname: string }[];
}
