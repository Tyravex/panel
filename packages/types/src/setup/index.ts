import type { PluginPresentation } from '../plugins/plugin-presentation.types';

export interface SetupStatus {
  required: boolean;
  ready: boolean;
  defaultLanguage: 'en' | 'pl';
  timeZone: string;
}

export interface SetupInput {
  owner: { username: string; email: string; password: string };
  panelName: string;
  language: 'en' | 'pl';
  timeZone: string;
  registrationEnabled: boolean;
  defaultRole: 'User';
  preferences?: SetupPreferences;
}

export interface SetupPreferences {
  plugins: string[];
  eggs: string[];
  smtp: boolean;
  mfa: boolean;
  officialAddons?: boolean;
}

export interface SetupOnboardingCatalogItem {
  kind: 'plugin' | 'egg';
  id: string;
  name: string;
  description?: string;
  presentation?: PluginPresentation;
  installedVersion?: string;
  version: string;
  sha256: string;
  state: 'AVAILABLE' | 'INSTALLED' | 'DISABLED' | 'UNAVAILABLE';
  source: 'BUNDLED' | 'OFFICIAL';
  reason?: string;
}

export interface SetupOnboardingCatalog {
  plugins: SetupOnboardingCatalogItem[];
  eggs: SetupOnboardingCatalogItem[];
  errors: string[];
}

export interface SetupOnboardingItemInput {
  kind: 'plugin' | 'egg';
  id: string;
  version: string;
  sha256: string;
  requestId: string;
}

export interface SetupOnboardingItemOutcome extends SetupOnboardingItemInput {
  status: 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'UNKNOWN';
  startedAt: string;
  leaseExpiresAt: string;
  finishedAt?: string;
  errorCode?: string;
}

export interface SetupOnboardingState {
  preferences: SetupPreferences;
  items: SetupOnboardingItemOutcome[];
  completed: boolean;
}

export interface SetupDeploymentInfo {
  installationMode: 'basic' | 'advanced';
  proxyMode: 'automatic' | 'external';
  proxyHttpPort: number;
}

export interface SetupCheck {
  key: 'database' | 'migrations' | 'redis' | 'storage' | 'https' | 'runtime' | 'disk';
  status: 'passed' | 'warning' | 'failed';
}

export interface SetupChecks {
  ready: boolean;
  checks: SetupCheck[];
  deployment?: SetupDeploymentInfo;
  report?: SetupReadinessReport;
}

export interface SetupReadinessReport {
  format: 'tyravex.setup-readiness.v1';
  generatedAt: string;
  deployment: SetupDeploymentInfo;
  runtime: { nodeMajor: number; platform: string; architecture: string };
  storage: { freeBytes: number | null };
  checks: SetupCheck[];
  notes: string[];
}
