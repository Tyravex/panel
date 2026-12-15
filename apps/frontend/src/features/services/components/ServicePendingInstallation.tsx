import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/shared/ui/dialog/ConfirmDialog';
import { adminServicesApi, type AdminServiceJob } from '../api/adminServicesApi';
import { getServiceErrorMessage } from '../lib/serviceForm';

export const ServicePendingInstallation = ({ serviceId, job, canInstall, disabled, onCancelled }: {
  serviceId: string; job: AdminServiceJob; canInstall: boolean; disabled: boolean; onCancelled: () => void;
}) => {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const cancel = async () => {
    if (busy || disabled || !canInstall || !job.canCancel) return;
    setBusy(true); setError('');
    try { await adminServicesApi.cancelInstallation(serviceId, job.id); onCancelled(); }
    catch (reason) { setError(getServiceErrorMessage(reason, t('adminServices.unexpectedError'))); }
    finally { setBusy(false); setConfirm(false); }
  };
  return <div className="space-y-3">
    <p role="status">{t(`services.jobs.statuses.${job.status}`, { defaultValue: job.status })} — {job.progress}%</p>
    <p className="text-sm text-text-secondary">{t(job.canCancel ? 'adminServices.pendingInstallation.waiting' : 'adminServices.pendingInstallation.protected')}</p>
    {error && <p role="alert">{error}</p>}
    {canInstall && job.canCancel && <button type="button" disabled={busy || disabled} className="rounded-xl border border-border-subtle px-4 py-2 disabled:opacity-50"
      onClick={() => setConfirm(true)}>{t('adminServices.pendingInstallation.cancel')}</button>}
    <ConfirmDialog open={confirm} busy={busy} title={t('adminServices.pendingInstallation.cancel')}
      description={t('adminServices.pendingInstallation.confirm')} confirmLabel={t('adminServices.pendingInstallation.cancel')}
      onCancel={() => { if (!busy) setConfirm(false); }} onConfirm={() => void cancel()} />
  </div>;
};
