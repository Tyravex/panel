import type { DomainState } from "./domain.types";

export interface AdminDomainAssignment {
  id: string;
  hostname: string;
  alias: string;
  kind: "MANAGED" | "CUSTOM";
  status: DomainState;
  isPrimary: boolean;
  checkedAt: string | null;
  errorCode: string | null;
  service: { id: string; name: string };
  node: { id: string; name: string } | null;
  port: number | null;
}
