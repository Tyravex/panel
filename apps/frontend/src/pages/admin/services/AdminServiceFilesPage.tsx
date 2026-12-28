import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/shared/session/model/auth.store';
import { AdminServiceHeader } from '@/features/services/components/AdminServiceHeader';
import { ServiceProjectFilesEditor } from '@/features/services/files/ServiceProjectFilesEditor';

export const AdminServiceFilesPage = () => {
  const { id } = useParams(); const { t } = useTranslation();
  const canManage = useAuthStore((state) => !!state.user?.permissions?.includes('service:manage:any'));
  return <div className="space-y-6"><AdminServiceHeader title={t('services.sources.filesTitle')} id={id} />{id && <ServiceProjectFilesEditor serviceId={id} administrative disabled={!canManage} />}</div>;
};
