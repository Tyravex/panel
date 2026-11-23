import { useTranslation } from 'react-i18next';
import { EggsNavigation } from '@/features/eggs/components/EggsNavigation';
import { EggCatalogBrowser } from '@/features/eggs/catalog/EggCatalogBrowser';

export const AdminEggMarketplacePage = () => {
  const { t } = useTranslation();
  return <div className="space-y-6"><h1 className="text-3xl font-bold">{t('eggs.marketplace.title')}</h1><EggsNavigation /><EggCatalogBrowser /></div>;
};
