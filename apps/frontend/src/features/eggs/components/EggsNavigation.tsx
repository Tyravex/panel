import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/app/store/auth.store';

export const EggsNavigation = () => {
  const { t } = useTranslation();
  const canBrowse = useAuthStore(state => !!state.user?.permissions?.includes('egg-repository:sync'));
  return <nav aria-label={t('eggs.navigation')} className="flex gap-3 border-b border-border-subtle pb-3">
    {canBrowse && <NavLink to="/admin/eggs/marketplace" className={({ isActive }) => `rounded-xl px-4 py-2 text-sm ${isActive ? 'bg-primary/15 text-primary' : 'text-text-secondary'}`}>{t('eggs.marketplace.title')}</NavLink>}
    {[['/admin/eggs', 'eggs.library'], ['/admin/eggs/repositories', 'eggs.repositories'], ['/admin/eggs/tags', 'eggs.tags']].map(([to, label]) =>
      <NavLink key={to} to={to} end className={({ isActive }) => `rounded-xl px-4 py-2 text-sm ${isActive ? 'bg-primary/15 text-primary' : 'text-text-secondary'}`}>{t(label)}</NavLink>)}
  </nav>;
};
