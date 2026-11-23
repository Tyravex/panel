import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/app/store/auth.store';
import { adminServicesApi, type AdminServiceJob } from '../api/adminServicesApi';
import { getServiceErrorMessage } from '../lib/serviceForm';

export const ServiceLifecycleActions = ({ serviceId, installed, active, onQueued }: {
  serviceId: string; installed: boolean; active: boolean; onQueued: (job: AdminServiceJob) => void;
}) => {
  const { t } = useTranslation();
  const allowed = useAuthStore((state) => !!state.user?.permissions?.includes('service:manage:any'));
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  if (!installed || !allowed) return null;
  const run = async (action: 'start' | 'stop' | 'restart') => {
    if (busy || active) return; setBusy(true); setError('');
    try { onQueued(await adminServicesApi.lifecycle(serviceId, action)); }
    catch (reason) { setError(getServiceErrorMessage(reason, t('adminServices.unexpectedError'))); }
    finally { setBusy(false); }
  };
  return <div className="space-y-3">
    {error && <p role="alert">{error}</p>}
    <div className="flex gap-3">{(['start', 'stop', 'restart'] as const).map((action) => <button key={action} type="button"
      className="rounded-xl border border-border-subtle px-4 py-2 disabled:opacity-50" disabled={busy || active}
      onClick={() => void run(action)}>{t(`adminServices.lifecycle.${action}`)}</button>)}</div>
  </div>;
};
