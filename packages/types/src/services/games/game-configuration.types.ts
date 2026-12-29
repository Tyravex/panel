export interface DedicatedGameConfiguration {
  /** Deliberately excludes game passwords and external-account tokens. */
  values: Record<string, string>;
  passwordConfigured: boolean;
  isOwner: boolean;
  canManage: boolean;
}
