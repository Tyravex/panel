import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { OwnerServiceEnvironmentEditor } from '@/features/services/configuration/components/OwnerServiceEnvironmentEditor';

export function ServiceEnvironmentPage() {
  const { id = '' } = useParams(); const { t } = useTranslation(); const client = useQueryClient();
  return <div className="space-y-4"><Link to={`/services/${id}`} className="text-primary">← {t('services.workspace.console.title')}</Link><p className="rounded-xl border border-border-subtle p-4 text-sm text-text-secondary">{t('services.live.environmentNote')}</p><OwnerServiceEnvironmentEditor serviceId={id} disabled={false} onSaved={() => client.invalidateQueries({ queryKey: ['service-installation-readiness'] })}/></div>;
}
