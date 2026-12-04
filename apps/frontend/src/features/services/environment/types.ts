import type {
  ServiceEnvironmentDetails,
  ServiceEnvironmentVariable,
} from "@shared/types";

export type EnvironmentVariable = ServiceEnvironmentVariable;
export interface EnvironmentFormMetadata extends ServiceEnvironmentDetails {
  fileValues?: Record<string, string>;
  fileStatus?: "loaded" | "missing" | "unavailable" | "invalid";
}
export interface EnvironmentFileSnapshot {
  text: string;
  hash: string;
  exists: boolean;
}
export interface EnvironmentFileApi {
  read(id: string): Promise<EnvironmentFileSnapshot>;
  write(
    id: string,
    text: string,
    hash: string,
  ): Promise<{ hash: string; text: string }>;
}
export interface ServiceEnvironmentFormApi {
  load(id: string): Promise<EnvironmentFormMetadata>;
  save(id: string, values: Record<string, string | null>): Promise<unknown>;
  file?: EnvironmentFileApi;
}
