import type { PanelResetGroup } from '@shared/types';

/** Fixed application tables. Unknown extensions must be reviewed before a reset. */
export const RESET_TABLE_GROUPS: Record<PanelResetGroup, readonly string[]> = {
  accounts: [
    'User',
    'UserRole',
    'Role',
    'Permission',
    '_PermissionToRole',
    'RbacSettings',
    'UserMfa',
    'UserPasskey',
    'UserExternalIdentity',
    'AccountApiKey',
    'AccountSshKey',
    'UserServiceOrganization',
    'NotificationPreference',
  ],
  infrastructure: [
    'Region',
    'Location',
    'Node',
    'NodeAgentUpdateState',
    'NodeAgentUpdateOperation',
    'NodeAddress',
    'NodeDomainEndpoint',
    'NodePortPool',
    'NodePortExclusion',
    'NodePortReservation',
    'DomainZone',
    'DomainSettings',
    'ServiceDatabaseHost',
  ],
  services: [
    'Service',
    'ServiceCategory',
    'ServicePresentation',
    'ServiceDatabasePolicy',
    'ServiceDatabase',
    'ServiceDatabaseUser',
    'ServiceDatabaseBackup',
    'ServiceDatabaseOperation',
    'ServiceDatabaseBackupSchedule',
    'ServiceDatabaseBackupPolicy',
    'ServiceEggConfiguration',
    'ServiceGameAuthorization',
    'ServiceMinecraftConfiguration',
    'ServicePortAllocation',
    'ServiceSchedule',
    'ServiceScheduleRun',
    'ServiceScheduleAuthor',
    'ServiceScheduleRunAuthor',
    'ServiceRuntimePolicy',
    'ServiceRuntimeEvent',
    'ServiceSftpCredential',
    'ServiceWorkspaceOperation',
    'ServiceInvitation',
    'ServiceMember',
    'ServiceSoftwareConfiguration',
    'ServiceSoftwareOperation',
    'ServiceTransfer',
    'ServiceTransferCommand',
    'ServiceDomainPolicy',
    'ServiceDomain',
    'Job',
    'AgentCommand',
  ],
  eggs: ['Egg', 'EggRepository', 'EggTag', 'EggTagAssignment'],
  plugins: ['Plugin', 'PluginRepository', 'Language'],
  appearance: [
    'ArtworkAsset',
    'ArtworkChoice',
    'PanelBrandingSettings',
    'PanelBrandingHistory',
    'PanelTheme',
    'ThemeSettings',
  ],
  history: [
    'NotificationDeliveryAttempt',
    'NotificationDelivery',
    'AdminAuditLog',
    'Notification',
    'ConfigurationRevision',
    'tyravex_legacy_hosting.ServiceServerLink',
    'tyravex_legacy_hosting.RetiredPermission',
    'tyravex_legacy_hosting.RolePermission',
    'tyravex_legacy_hosting.ServerMember',
    'tyravex_legacy_hosting.Server',
  ],
};
export const RESET_ALWAYS_TABLES = ['SystemTask', '_prisma_migrations'];
export const RESET_SETTINGS_TABLES = [
  'PanelSetting',
  'SystemConfiguration',
  'SystemAlertIncident',
  'SystemAlertEscalation',
  'PanelMailCredential',
  'PanelInstallation',
  'AuditSettings',
  'Session',
  'AuthenticationChallenge',
  'AccountEmailChange',
  'LoginMethodChallenge',
  'AuthenticationMethodSettings',
];
export const RESET_KNOWN_TABLES = new Set([
  ...Object.values(RESET_TABLE_GROUPS).flat(),
  ...RESET_ALWAYS_TABLES,
  ...RESET_SETTINGS_TABLES,
]);
export type ResetForeignKey = {
  child: string;
  parent: string;
  onDelete?: string;
};
export function resetTableSql(name: string) {
  if (!RESET_KNOWN_TABLES.has(name)) throw new Error('RESET_UNKNOWN_SCHEMA');
  const parts = name.includes('.') ? name.split('.') : ['public', name];
  return parts.map((part) => `"${part}"`).join('.');
}

export function retainedTables(
  mode: 'selective' | 'full',
  keep: readonly PanelResetGroup[],
  edges: ResetForeignKey[],
) {
  const retained = new Set<string>();
  if (mode === 'full') return retained;
  // The initiating Owner, its protected role and recovery factors always survive a selective reset.
  for (const name of RESET_TABLE_GROUPS.accounts) retained.add(name);
  retained.add('PanelInstallation');
  for (const group of keep)
    for (const name of RESET_TABLE_GROUPS[group]) retained.add(name);
  let changed = true;
  while (changed) {
    changed = false;
    // A plugin retained through another group (for example a theme) has the
    // same logical dependencies as an explicitly retained plugin.
    if (retained.has('Plugin'))
      for (const group of [
        'accounts',
        'services',
        'eggs',
        'infrastructure',
      ] as const)
        for (const name of RESET_TABLE_GROUPS[group])
          if (!retained.has(name)) {
            retained.add(name);
            changed = true;
          }
    if (retained.has('Service'))
      for (const group of [
        'services',
        'accounts',
        'infrastructure',
        'eggs',
        'appearance',
      ] as const)
        for (const name of RESET_TABLE_GROUPS[group])
          if (!retained.has(name)) {
            retained.add(name);
            changed = true;
          }
    for (const { child, parent, onDelete } of edges)
      if (
        onDelete !== 'n' &&
        retained.has(child) &&
        !retained.has(parent) &&
        // A per-service preference is derived account data, not a reason to retain the service.
        // The executor removes these scoped rows before deleting their referenced services.
        !(child === 'NotificationPreference' && parent === 'Service')
      ) {
        retained.add(parent);
        changed = true;
      }
  }
  return retained;
}

export function deletionOrder(
  tables: readonly string[],
  edges: ResetForeignKey[],
) {
  const remaining = new Set(tables),
    ordered: string[] = [];
  while (remaining.size) {
    const next = [...remaining]
      .sort()
      .find(
        (name) =>
          !edges.some(
            (edge) =>
              edge.parent === name &&
              edge.child !== name &&
              remaining.has(edge.child),
          ),
      );
    if (!next) throw new Error('RESET_CYCLIC_SCHEMA');
    remaining.delete(next);
    ordered.push(next);
  }
  return ordered;
}
