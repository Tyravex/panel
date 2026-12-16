export interface UserPreferencesUpdate {
  language: string;
}

export interface UpdateProfileInput {
  firstName: string | null;
  lastName: string | null;
}
export interface ProfileResponse extends UpdateProfileInput {
  id: number;
  username: string;
  email: string;
}
export interface AvatarResponse {
  id: number;
  avatar: string | null;
}
export interface NotificationPreferences {
  showSuccess: boolean;
}
export interface NotificationRecord {
  id: number;
  content: string;
  read: boolean;
  createdAt: string;
}
export interface NotificationHistoryResponse {
  items: NotificationRecord[];
  nextCursor: number | null;
}
export type ServiceAppearancePreferences = {
  navigation: "side" | "top";
  showResources: boolean;
  compact: boolean;
  advanced: boolean;
  autoScroll: boolean;
  wrapLines: boolean;
  timestamps: boolean;
  fontSize: 12 | 14 | 16;
};
export interface SessionIdlePolicy {
  maximumMinutes?: number | null;
  minutes: number | null;
  lastActivityAt: string;
  expiresAt: string;
  serverTime: string;
}
