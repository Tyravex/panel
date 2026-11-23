import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { usePluginCatalogUpdates } from './usePluginCatalogUpdates';

export function PluginCatalogCheck({ automatic = false }: { automatic?: boolean }) {
  const { t } = useTranslation();
  const query = usePluginCatalogUpdates({ automatic });
  return <button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}
    className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2 text-sm font-medium disabled:opacity-50">
    <Download size={17} aria-hidden="true" />{t(query.isFetching ? 'common.loading' : 'adminPlugins.catalogUpdates.check')}
  </button>;
}

export function PluginCatalogSummary() {
  const { t } = useTranslation();
  const query = usePluginCatalogUpdates();
  if (query.isError) return <p role="alert" className="text-sm text-amber-300">{t('adminPlugins.catalogUpdates.checkFailed')}</p>;
  if (!query.data) return null;
  return <div className="space-y-2 text-sm" aria-live="polite">
    {!!query.data.errors.length && <p className="text-amber-300">{t('adminPlugins.catalogUpdates.partialFailure')}: {query.data.errors.map(source => source.repositoryName).join(', ')}</p>}
    {query.data.updates.length ? <p className="text-primary">{t('adminPlugins.catalogUpdates.found', { count: new Set(query.data.updates.map(update => update.pluginId)).size })}</p>
      : !query.data.errors.length && <p className="text-text-secondary">{t('adminPlugins.catalogUpdates.noUpdates')}</p>}
  </div>;
}

export function PluginCatalogBadge({ id, version }: { id: string; version: string }) {
  const { t } = useTranslation();
  const query = usePluginCatalogUpdates();
  const versions = [...new Set(query.data?.updates
    .filter(update => update.pluginId === id && update.installedVersion === version)
    .map(update => update.availableVersion) ?? [])];
  return versions.length ? <span className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-1 text-xs text-amber-300">{t('adminPlugins.updates.available')} → {versions.map(value => `v${value}`).join(' / ')}</span> : null;
}
