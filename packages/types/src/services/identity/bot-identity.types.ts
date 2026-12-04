export interface BotIdentitySelection {
  source: "auto" | "panel" | "file";
  key?: string;
}
export type BotIdentityStatus =
  | "PENDING"
  | "READY"
  | "NO_AVATAR"
  | "TOKEN_MISSING"
  | "TOKEN_AMBIGUOUS"
  | "SOURCE_UNAVAILABLE"
  | "REMOTE_UNAVAILABLE"
  | "NOT_INSTALLED"
  | "NOT_BOT";
export interface BotIdentityMetadata {
  status: BotIdentityStatus;
  name?: string;
  platform?: "discord" | "telegram";
  avatarVersion: string | null;
  stale?: boolean;
  refreshing?: boolean;
  observedAt?: string;
}
