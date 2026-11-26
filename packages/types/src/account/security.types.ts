export interface MfaChallenge {
  mfaRequired: true;
  challengeToken: string;
}
export interface MfaStatus {
  required?: boolean;
  graceEndsAt?: string | null;
  enrollmentEnabled: boolean;
  enabled: boolean;
  keyReady: boolean;
  recoveryCodesRemaining: number;
}
export interface AccountSession {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  lastActivityAt: string;
  expiresAt: string;
  mfaVerifiedAt: string | null;
  current: boolean;
}
export interface AccountSessions {
  items: AccountSession[];
  hasMore: boolean;
}
