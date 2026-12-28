import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/shared/session/model/auth.store';
import { getApiErrorMessage } from '@/shared/lib/errors/getApiErrorMessage';
import { ConfirmDialog } from '@/shared/ui/dialog/ConfirmDialog';
import { eggsApi } from '../api/eggsApi';

export const EggServiceUpdateAction = ({ eggId }: { eggId: string }) => {
  const { t } = useTranslation();
  const allowed = useAuthStore(state => ['egg:manage', 'service:manage:any'].every(permission => state.user?.permissions?.includes(permission)));
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Awaited<ReturnType<typeof eggsApi.applyToServices>> | null>(null);
  const apply = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { setResult(await eggsApi.applyToServices(eggId)); setConfirm(false); }
    catch (reason) { setError(getApiErrorMessage(reason)); setConfirm(false); }
    finally { setBusy(false); }
  };
  if (!allowed) return null;
  return <section className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4">
    <h3 className="font-semibold">{t('eggs.catalogFlow.serviceUpdates')}</h3><p className="text-sm text-text-secondary">{t('eggs.catalogFlow.serviceUpdatesHelp')}</p>
    <button type="button" disabled={busy} className="rounded-lg border border-primary/40 px-4 py-2 text-primary disabled:opacity-40" onClick={() => setConfirm(true)}>{t('eggs.catalogFlow.applyToServices')}</button>
    {error && <p role="alert" className="text-rose-300">{error}</p>}
    {result && <div role="status" className="space-y-2 text-sm"><p>{t('eggs.catalogFlow.servicesResult', { updated: result.updated, skipped: result.skipped.length })}</p>{result.skipped.map(row => <p key={row.serviceId}><Link className="text-primary underline" to={`/admin/services/${encodeURIComponent(row.serviceId)}/edit`}>{row.serviceId}</Link> — {t(`eggs.catalogFlow.${row.reason}`)}</p>)}</div>}
    <ConfirmDialog open={confirm} title={t('eggs.catalogFlow.applyToServices')} description={t('eggs.catalogFlow.serviceUpdatesHelp')} confirmLabel={t('common.confirm')} busy={busy} onCancel={() => { if (!busy) setConfirm(false); }} onConfirm={() => void apply()} />
  </section>;
};
