export interface LoginMethodProvider {
  id: string;
  name: string;
  enabled: boolean;
  ready: boolean;
}
export interface LoginMethodSettings {
  enabled: boolean;
  version: number;
  origin: string | null;
  rpId: string | null;
  ready: boolean;
}
export interface AccountLoginMethods {
  settings: LoginMethodSettings;
  providers: LoginMethodProvider[];
  passkeys: {
    id: string;
    name: string;
    createdAt: string;
    lastUsedAt: string | null;
  }[];
  identities: {
    id: string;
    providerId: string;
    label: string;
    createdAt: string;
  }[];
}
/** Protocol responses are validated by the host/library, never trusted as account identity. */
export interface MethodLoginResult {
  success?: boolean;
  mfaRequired?: boolean;
  challengeToken?: string;
  loginMethod?: true;
}
export interface OAuthProviderConfiguration {
  enabled: boolean;
  clientId: string;
  hasSecret: boolean;
  keyReady: boolean;
  revision: number;
  redirectUri: string | null;
}
export interface AdminLoginMethods {
  settings: LoginMethodSettings;
  providers: (OAuthProviderConfiguration & { id: string; name: string })[];
}
export interface PublicLoginMethods {
  passkeys: boolean;
  providers: { id: string; name: string }[];
}
