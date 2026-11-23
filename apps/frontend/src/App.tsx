import { useTranslation } from 'react-i18next';
import { AppProviders } from '@/app/providers/AppProviders';
import { AppRouter } from '@/app/router/RouterProvider';
import { useAppBootstrap } from '@/app/bootstrap/useAppBootstrap';

export default function App() {
  const ready = useAppBootstrap();
  const { t } = useTranslation();
  if (!ready) return <div role="status" aria-live="polite">{t('common.loading')}</div>;
  return <AppProviders><AppRouter /></AppProviders>;
}
