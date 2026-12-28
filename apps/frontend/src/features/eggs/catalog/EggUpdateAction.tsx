import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/shared/session/model/auth.store';
import { EggRepositoryCatalog } from '../components/EggRepositoryCatalog';
import { Modal } from '@/shared/ui/dialog/Modal';

export const EggUpdateAction = ({ repositoryId, eggKey, currentVersion }: { repositoryId: string; eggKey: string; currentVersion: string }) => {
  const { t } = useTranslation();
  const allowed = useAuthStore(state => ['egg-repository:sync', 'egg:import'].every(permission => state.user?.permissions?.includes(permission)));
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!allowed) return null;
  return <div><button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className="rounded-lg bg-primary px-3 py-2 text-white">{t('eggs.catalogFlow.update')}</button>
    <Modal open={open} title={t('eggs.catalogFlow.updateTitle')} description={`${eggKey} · v${currentVersion}`} busy={busy} onClose={() => setOpen(false)}>
      {open && <EggRepositoryCatalog repositoryId={repositoryId} enabled autoLoad eggKey={eggKey} currentVersion={currentVersion} onBusyChange={setBusy} />}
    </Modal>
  </div>;
};
