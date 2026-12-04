import type { ServiceEnvironmentMetadata } from "../../eggs/egg-catalog.types";

export interface ServiceEnvironmentVariable {
  name: string;
  required: boolean;
  secret: boolean;
  origin?: "egg" | "custom";
}

/** Names and declarations only. Saved environment values never leave storage. */
export interface ServiceEnvironmentDetails extends ServiceEnvironmentMetadata {
  stored?: string[];
  variables?: ServiceEnvironmentVariable[];
  editable?: boolean;
  sourceFileReadable?: boolean;
}
