import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { PluginCatalogUpdatePreview } from "@shared/types";
import { getApiErrorMessage } from '@/shared/lib/errors/getApiErrorMessage';
import { pluginsApi } from '../../api/pluginsApi';
import { usePluginCatalogUpdates } from './usePluginCatalogUpdates';

export function PluginCatalogUpdate({ id, version, busy, onBusy, onUpdated }: {
  id: string; version: string; busy: boolean; onBusy: (value: boolean) => void; onUpdated: (version: string) => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const query = usePluginCatalogUpdates();
  const [repositoryId, setRepositoryId] = useState('');
  const [preview, setPreview] = useState<PluginCatalogUpdatePreview | null>(null);
  const [error, setError] = useState('');
  const candidates = query.data?.updates.filter(update => update.pluginId === id && update.installedVersion === version) ?? [];
  const selected = candidates.find(candidate => candidate.repositoryId === repositoryId) ?? candidates[0];
  const report = (reason: unknown) => {
    const code = getApiErrorMessage(reason);
    setError(t(`adminPlugins.catalogUpdates.errors.${code}`, { defaultValue: t('adminPlugins.catalogUpdates.failed') }));
  };
  const inspect = async () => {
    if (!selected || busy || query.isFetching) return;
    onBusy(true); setError(''); setPreview(null);
    try { setPreview(await pluginsApi.previewCatalogUpdate(id, selected.repositoryId)); }
    catch (reason) { report(reason); }
    finally { onBusy(false); }
  };
  const update = async () => {
    if (!preview || busy || preview.repositoryId !== selected?.repositoryId) return;
    onBusy(true); setError('');
    try {
      const result = await pluginsApi.updateFromCatalog(id, {
        repositoryId: preview.repositoryId, availableVersion: preview.availableVersion,
        sha256: preview.sha256, expectedUpdatedAt: preview.expectedUpdatedAt,
      });
      void client.invalidateQueries({ queryKey: ['themes'] });
      void client.resetQueries({ queryKey: ['plugin-catalog-updates'] });
      onUpdated(result.version);
    } catch (reason) { report(reason); setPreview(null); }
    finally { onBusy(false); }
  };
  return <section className="space-y-4 rounded-xl border border-primary/30 bg-primary/5 p-4">
    <h3 className="font-semibold">{t('adminPlugins.catalogUpdates.title')}</h3>
    <p className="text-sm text-text-secondary">{t('adminPlugins.catalogUpdates.help')}</p>
    <button type="button" disabled={busy || query.isFetching} onClick={() => { setPreview(null); setError(''); void query.refetch(); }} className="rounded-xl border border-border-subtle px-3 py-2 text-sm disabled:opacity-40">
      {t(query.isFetching ? 'common.loading' : 'adminPlugins.catalogUpdates.check')}
    </button>
    {query.isError && <p role="alert" className="text-sm text-amber-300">{t('adminPlugins.catalogUpdates.checkFailed')}</p>}
    {!!query.data?.errors.length && <p className="text-sm text-amber-300">{t('adminPlugins.catalogUpdates.partialFailure')}: {query.data.errors.map(source => source.repositoryName).join(', ')}</p>}
    {query.data && !candidates.length && !query.isError && !query.data.errors.length && <p className="text-sm text-text-secondary">{t('adminPlugins.catalogUpdates.noUpdates')}</p>}
    {!!candidates.length && <>
      <label className="block space-y-2 text-sm"><span>{t('adminPlugins.catalogUpdates.source')}</span>
        <select className="block w-full rounded-xl border border-border-subtle bg-surface p-3" value={selected?.repositoryId ?? ''} disabled={busy || query.isFetching}
          onChange={event => { setRepositoryId(event.target.value); setPreview(null); setError(''); }}>
          {candidates.map(candidate => <option key={candidate.repositoryId} value={candidate.repositoryId}>{candidate.repositoryName} · v{candidate.availableVersion} · {t(candidate.isOfficial ? 'adminPlugins.repositories.official' : 'adminPlugins.catalogUpdates.community')}</option>)}
        </select>
      </label>
      {!preview && <button type="button" disabled={busy || query.isFetching} onClick={() => void inspect()} className="rounded-xl bg-primary px-4 py-2 text-white disabled:opacity-40">{t('adminPlugins.catalogUpdates.preview')}</button>}
    </>}
    {preview && preview.repositoryId === selected?.repositoryId && <div className="space-y-3 text-sm">
      <p className="text-lg font-semibold">{t('adminPlugins.catalogUpdates.versionChange', { from: preview.installedVersion, to: preview.availableVersion })}</p>
      <p className="break-all text-text-secondary">{preview.repositoryName} · {preview.repositoryUrl}</p>
      <p className="break-all font-mono text-xs">{t('adminPlugins.catalogUpdates.checksum', { sha256: preview.sha256 })}</p>
      {!preview.isOfficial && <p className="text-amber-300">{t('adminPlugins.catalogUpdates.communityHelp')}</p>}
      <button type="button" disabled={busy || query.isFetching} onClick={() => void update()} className="rounded-xl bg-primary px-4 py-2 text-white disabled:opacity-40">{t('adminPlugins.catalogUpdates.confirm')}</button>
    </div>}
    {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
  </section>;
}
