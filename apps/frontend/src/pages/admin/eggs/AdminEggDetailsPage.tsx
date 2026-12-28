import { EggActivationCard } from '@/features/eggs/components/EggActivationCard';
import { EggDeleteAction } from '@/features/eggs/components/EggDeleteAction';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/shared/session/model/auth.store';
import { useAdminEgg } from '@/features/eggs/hooks/useAdminEgg';
import { EggTagAssignmentEditor } from '@/features/eggs/components/EggTagAssignmentEditor';
import { EggVersionHistory } from '@/features/eggs/components/EggVersionHistory';

export const AdminEggDetailsPage = () => {
  const { id } = useParams(); const { t } = useTranslation(); const { egg, loading, error, refresh } = useAdminEgg(id);
  const permissions = useAuthStore((state) => state.user?.permissions);
  return <div className="space-y-6"><Link to="/admin/eggs">← {t('eggs.library')}</Link><h1 className="text-3xl font-bold">{egg?.name ?? t('eggs.details')}</h1>
    {error && <p role="alert">{error}</p>}{loading && <p role="status">{t('common.loading')}</p>}
    {egg && <><EggActivationCard egg={egg} refreshing={loading} onChanged={refresh} /><p>{egg.description}</p>
      <p>{t('eggs.usedByServices', { count: egg._count?.services ?? 0 })}</p>
      <EggTagAssignmentEditor key={egg.id} eggId={egg.id} canEdit={!!permissions?.includes('egg:manage')} />
      <EggVersionHistory key={`${egg.id}-${egg.isEnabled}`} eggId={egg.id} />
      {egg.provenance && <section className="space-y-2 rounded-xl border border-border-subtle p-4 text-sm"><h2 className="font-semibold">{t('eggs.provenance')}</h2>
        <p className="break-all">{egg.provenance.url}</p><p className="break-all font-mono">Commit: {egg.provenance.commit ?? '—'}</p><p className="break-all font-mono">SHA-256: {egg.provenance.sha256}</p>
      </section>}
      {egg.manifest.catalog && <p className="text-amber-300">{t('eggs.contractV2Required')}</p>}
      <div className="flex flex-wrap gap-3">
        {permissions?.includes('egg:manage') && <EggDeleteAction egg={egg}/>}
        {permissions?.includes('egg:manage') && <Link className="rounded-xl border border-border-subtle px-4 py-2" to={`/admin/eggs/${id}/edit`}>{t('eggs.edit')}</Link>}
      </div><details className="rounded-2xl border border-border-subtle p-5"><summary>{t('eggs.manifest')}</summary><pre className="mt-4 overflow-x-auto text-xs">{JSON.stringify(egg.manifest, null, 2)}</pre></details>
    </>}

  </div>;
};
