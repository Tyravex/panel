import type { ServiceAccessSummary } from '@shared/types';

const blockersByPermission: Record<string, readonly string[]> = {
  'service:network:view': [
    'NETWORK_REQUIREMENTS_MISSING',
    'NETWORK_ADDRESS_REQUIRED',
    'NETWORK_ADVERTISED_IPV4_REQUIRED',
    'NETWORK_PORT_GROUP_REQUIRED',
    'AGENT_NETWORK_UNAVAILABLE',
    'MINECRAFT_PORT_INVALID',
    'STEAM_PORT_PAIR_UNAVAILABLE',
    'STEAM_PORT_ALLOCATION_INVALID',
  ],
  'service:resources:view': [
    'INVALID_RESOURCE_LIMITS',
    'VALHEIM_RESOURCES_REQUIRED',
    'HYTALE_RESOURCES_REQUIRED',
    'SEVEN_DAYS_RESOURCES_REQUIRED',
  ],
  'service:environment:view': [
    'REQUIRED_VARIABLES_MISSING',
    'VALHEIM_CONFIGURATION_INVALID',
    'SEVEN_DAYS_CONFIGURATION_INVALID',
    'HYTALE_PATCHLINE_INVALID',
    'HYTALE_DOWNLOAD_AUTH_REQUIRED',
    'HYTALE_SERVER_AUTH_REQUIRED',
  ],
  'service:software:view': [
    'EGG_REQUIRED',
    'EGG_UNAVAILABLE',
    'AGENT_INSTALL_EXECUTION_UNAVAILABLE',
    'AGENT_STEAM_UNAVAILABLE',
    'MINECRAFT_CONFIGURATION_REQUIRED',
    'AGENT_MINECRAFT_UNAVAILABLE',
    'AGENT_PACKAGE_MANAGER_UNAVAILABLE',
    'PANEL_INSTALL_DISPATCH_UNAVAILABLE',
    'AGENT_FILE_SOURCE_UNAVAILABLE',
    'APPLICATION_PROFILE_REQUIRED',
    'PUBLIC_GIT_PROJECT_REQUIRED',
    'PROJECT_FILES_REQUIRED',
    'PROJECT_PACKAGE_REQUIRED',
    'PROJECT_PACKAGE_INVALID',
    'PROJECT_START_SCRIPT_REQUIRED',
    'PROJECT_ENTRYPOINT_REQUIRED',
    'PROJECT_LOCKFILE_REQUIRED',
    'PROJECT_FILES_UNAVAILABLE',
    'MINECRAFT_FILES_REQUIRED',
    'MINECRAFT_EULA_REQUIRED',
    'VALHEIM_BINARY_REQUIRED',
    'HYTALE_FILES_REQUIRED',
    'SEVEN_DAYS_BINARY_REQUIRED',
  ],
};
const commonBlockers = new Set([
  'NODE_OFFLINE',
  'OWNER_REQUIRED',
  'NODE_REQUIRED',
  'EMAIL_VERIFICATION_REQUIRED',
  'AGENT_WORKSPACE_UNAVAILABLE',
]);
const restricted = 'SERVICE_READINESS_DETAILS_RESTRICTED';

/** Only known codes are exposed; arbitrary agent strings cannot become a data side channel. */
export function projectOwnerReadiness(
  result: {
    ready: boolean;
    startReady: boolean;
    canKill: boolean;
    blockers: string[];
    startBlockers: string[];
    missingVariables: string[];
  },
  access: ServiceAccessSummary,
) {
  const allowed = new Set([
    ...commonBlockers,
    ...Object.entries(blockersByPermission).flatMap(([permission, codes]) =>
      access.permissions.includes(permission as never) ? [...codes] : [],
    ),
  ]);
  const project = (codes: string[]) => [
    ...new Set(codes.map((code) => (allowed.has(code) ? code : restricted))),
  ];
  return {
    ready: result.ready,
    startReady: result.startReady,
    canKill:
      access.permissions.includes('service:power:stop') && result.canKill,
    blockers: project(result.blockers),
    startBlockers: project(result.startBlockers),
    missingVariables: access.permissions.includes('service:environment:view')
      ? result.missingVariables
      : [],
  };
}
