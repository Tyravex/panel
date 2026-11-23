import type { ServiceEnvironmentMetadata } from "@shared/types";

export interface EnvironmentVariable {
  name: string;
  required: boolean;
  secret: boolean;
}
export interface EnvironmentFormMetadata extends ServiceEnvironmentMetadata {
  sourceFileReadable?: boolean;
  fileValues?: Record<string, string>;
  fileStatus?: "loaded" | "missing" | "unavailable" | "invalid";
  variables?: EnvironmentVariable[];
  editable?: boolean;
}
export interface ServiceEnvironmentFormApi {
  load(id: string): Promise<EnvironmentFormMetadata>;
  save(id: string, values: Record<string, string | null>): Promise<unknown>;
}
