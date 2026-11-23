import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AdminServiceHeader } from '@/features/services/components/AdminServiceHeader';
import { MinecraftConfigurationForm } from '@/features/services/minecraft/MinecraftConfigurationForm';

export const AdminServiceMinecraftPage = () => {
  const { id } = useParams(); const { t } = useTranslation();
  return <div className="space-y-6"><AdminServiceHeader id={id} title={t('services.minecraft.title')} />{id && <MinecraftConfigurationForm serviceId={id} admin />}</div>;
};
