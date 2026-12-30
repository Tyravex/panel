export interface DedicatedGameConfiguration {
  /** Deliberately excludes game passwords and external-account tokens. */
  values: Record<string, string>;
  passwordConfigured: boolean;
  /** Presence only; stored token and password values are never returned. */
  secretPresence?: Record<string, boolean>;
  isOwner: boolean;
  canManage: boolean;
}
