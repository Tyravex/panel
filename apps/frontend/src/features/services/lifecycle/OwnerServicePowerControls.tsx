import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Play, RotateCw, Square, OctagonX } from 'lucide-react';
import { useOwnerInstallationReadiness } from '../installation/hooks/useOwnerInstallationReadiness';
import { getApiErrorMessage } from '@/shared/lib/getApiErrorMessage';
import { workspaceError } from '../workspace/lib/workspaceError';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { reconcileServicePower, requestServicePower, type ActiveServiceInstallJob, type ServicePowerAction } from '../api/services.api';

export const OwnerServicePowerControls = ({ serviceId, activeJob, blocked, onQueued, compact = false, inline = false }: {
  serviceId: string; activeJob: ActiveServiceInstallJob | null | undefined; blocked: boolean;
  onQueued: () => Promise<unknown>; compact?: boolean; inline?: boolean;
}) => {
  const readiness = useOwnerInstallationReadiness(serviceId);
  const startBlocked = readiness.isPending || readiness.isError || readiness.data?.startReady !== true;
  const canKill = readiness.data?.canKill === true;
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [queued, setQueued] = useState(false); const [confirmKill, setConfirmKill] = useState(false);
  const isDisabled = (action: ServicePowerAction) => busy || blocked || !!activeJob ||
    ((action === 'START' || action === 'RESTART') && startBlocked) || (action === 'KILL' && !canKill);
  const run = async (action: ServicePowerAction) => {
    if (isDisabled(action)) return;
    setBusy(true); setError(''); setQueued(false);
    try { await requestServicePower(serviceId, action); setQueued(true); await onQueued(); }
    catch (reason) { setError(getApiErrorMessage(reason)); }
    finally { setBusy(false); }
  };
  const feedback = <>
    {readiness.isPending && <p role="status">{t('common.loading')}</p>}
    {readiness.isError && <p role="alert">{getApiErrorMessage(readiness.error)}</p>}
    {!!readiness.data?.startBlockers?.length && <ul className="space-y-1 text-xs text-amber-300">{readiness.data.startBlockers.map((code) => <li key={code}>{t(`adminServices.installationBlockers.${code}`)}</li>)}</ul>}
    {activeJob && <p role="status">{t('services.power.active')}: {t(`services.jobs.types.${activeJob.type}`, { defaultValue: activeJob.type })} / {t(`services.jobs.statuses.${activeJob.status}`, { defaultValue: activeJob.status })}</p>}
    {queued && !activeJob && <p role="status">{t('services.power.queued')}</p>}
    <button type="button" className="text-primary" disabled={readiness.isFetching} onClick={() => void readiness.refetch()}>{t('common.refresh')}</button>
  </>;
  const icons = { START: Play, STOP: Square, RESTART: RotateCw, KILL: OctagonX };
  const buttons = <div className={`flex flex-wrap gap-2 ${inline ? 'lg:justify-end' : ''}`}>{(['START', 'STOP', 'RESTART', 'KILL'] as const).map((action) => {
    const Icon = icons[action];
    const label = action === 'KILL' ? t('services.power.kill') : t(`adminServices.lifecycle.${action.toLowerCase()}`);
    return <button type="button" key={action} disabled={isDisabled(action)}
      title={action === 'KILL' ? t(canKill ? 'services.power.killDescription' : 'services.power.killUnavailable') : undefined}
      onClick={() => action === 'KILL' ? setConfirmKill(true) : void run(action)}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${action === 'START' ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/20' : action === 'STOP' ? 'border-rose-400/25 bg-rose-400/10 text-rose-300 hover:bg-rose-400/20' : action === 'KILL' ? 'border-rose-500/40 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30' : 'border-border-subtle bg-white/5 text-text-primary hover:bg-white/10'}`}>
      <Icon size={14} aria-hidden="true" />{label}
    </button>;
  })}</div>;
  return <section aria-label={t('services.power.title')} className={inline ? 'min-w-0 space-y-2 text-xs' : `space-y-4 rounded-2xl border border-border-subtle bg-surface ${compact ? 'p-4' : 'p-6'}`}>
    {!inline && <h3 className="text-lg font-semibold">{t('services.power.title')}</h3>}
    {!compact && !inline && <><p className="text-sm text-text-secondary">{t('services.power.description')}</p>
      <p className="text-sm text-text-secondary">{t('services.sources.installEmpty')}</p>
      <Link className="block text-primary" to={`/services/${serviceId}/configuration`}>{t('services.configuration.action')}</Link></>}
    {inline ? <>{buttons}<details className="max-w-xl text-text-secondary lg:text-right"><summary className="cursor-pointer">{t('services.power.details')}</summary><div className="mt-2 space-y-2">{feedback}</div></details></> : <>{feedback}{buttons}</>}
    {error && <p role="alert" className="max-w-xl text-sm text-rose-300">{error}</p>}
    {activeJob?.outcomeUnknown && <div role="status" className="max-w-xl space-y-2 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-200">
      <p>{t('services.power.unknown')}</p>
      {activeJob.canReconcile && <button type="button" className="rounded-lg border border-amber-400/40 px-3 py-2 font-medium disabled:opacity-40" disabled={busy || blocked} onClick={async () => {
        setBusy(true); setError('');
        try { await reconcileServicePower(serviceId); await onQueued(); await readiness.refetch(); }
        catch (reason) { setError(workspaceError(reason, t)); }
        finally { setBusy(false); }
      }}>{t('services.power.reconcile')}</button>}
    </div>}
    {inline && activeJob && <p role="status" className="text-text-secondary lg:text-right">{t('services.power.active')}: {t(`services.jobs.types.${activeJob.type}`, { defaultValue: activeJob.type })} / {t(`services.jobs.statuses.${activeJob.status}`, { defaultValue: activeJob.status })}</p>}
    {inline && queued && !activeJob && <p role="status" className="text-text-secondary lg:text-right">{t('services.power.queued')}</p>}
    <ConfirmDialog open={confirmKill} destructive title={t('services.power.killConfirmTitle')} description={t('services.power.killConfirmDescription')}
      confirmLabel={t('services.power.killConfirm')} busy={busy} onCancel={() => setConfirmKill(false)} onConfirm={() => { setConfirmKill(false); void run('KILL'); }} />
  </section>;
};
