import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { EggRepository } from "@shared/types";
import { eggsApi } from '../api/eggsApi';
import { getApiErrorMessage } from '@/shared/lib/errors/getApiErrorMessage';
import { EggRepositoryCatalog } from '../components/EggRepositoryCatalog';
import { Modal } from '@/shared/ui/dialog/Modal';

export const EggCatalogBrowser = ({ onImported }: { onImported?: () => void }) => {
  const { t } = useTranslation();
  const [repositories, setRepositories] = useState<EggRepository[]>([]);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState<{ eggKey: string; currentVersion: string } | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void eggsApi.repositories(controller.signal).then(rows => {
      if (controller.signal.aborted) return;
      setRepositories(rows); setSelected(rows.find(row => row.isOfficial && row.status === 'ENABLED')?.id ?? rows[0]?.id ?? '');
    }).catch(reason => { if (!controller.signal.aborted) setError(getApiErrorMessage(reason)); });
    return () => controller.abort();
  }, []);
  const source = repositories.find(row => row.id === selected);
  return <div className="space-y-4">
    {error && <p role="alert">{error}</p>}
    <label className="block space-y-2"><span className="text-sm font-medium">{t('eggs.repositories')}</span><select className="w-full rounded-xl border border-border-subtle bg-surface p-3" value={selected} onChange={event => setSelected(event.target.value)}>
      <option value="" disabled>{t('eggs.catalogFlow.chooseRepository')}</option>{repositories.map(row => <option key={row.id} value={row.id}>{row.name}{row.isOfficial ? ` · ${t('eggs.officialRepository')}` : ''}</option>)}
    </select></label>
    {source && <EggRepositoryCatalog key={`${source.id}-${revision}`} repositoryId={source.id} enabled={source.status === 'ENABLED'} autoLoad onImported={onImported} onUpdateRequest={(eggKey, currentVersion) => setUpdating({ eggKey, currentVersion })} />}
    <Modal open={!!updating} title={t('eggs.catalogFlow.updateTitle')} description={updating?.eggKey} busy={updateBusy} onClose={() => { setUpdating(null); setRevision(value => value + 1); }}>
      {updating && source && <EggRepositoryCatalog key={`${source.id}-${updating.eggKey}`} repositoryId={source.id} enabled={source.status === 'ENABLED'} autoLoad eggKey={updating.eggKey} currentVersion={updating.currentVersion} onBusyChange={setUpdateBusy} onImported={onImported} />}
    </Modal>
  </div>;
};
