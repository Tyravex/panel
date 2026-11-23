import { Layers } from 'lucide-react';
import { serviceSectionIcons } from '../service-workspace.config';
import { useTranslation } from 'react-i18next';
import type { WorkspaceProfile } from '../profiles/workspaceProfiles';
import type { ServiceSection } from '../service-workspace.types';


export function ServiceWorkspaceNavigation({ profile, section, onSelect, orientation, advanced, compact }: {
  profile: WorkspaceProfile; section: ServiceSection; onSelect: (section: ServiceSection) => void; orientation: 'side' | 'top'; advanced: boolean; compact: boolean;
}) {
  const { t } = useTranslation();
  return <nav aria-label={t('dashboard.workspace.navigation')} data-orientation={orientation}
    className={`min-w-0 rounded-2xl border border-border-subtle bg-surface p-2 ${orientation === 'side' ? 'xl:sticky xl:top-5' : ''}`}>
    <div className={`flex gap-1 overflow-x-auto ${orientation === 'side' ? 'xl:flex-col' : ''}`}>
      {[...profile.sections, ...(advanced ? profile.upcoming : [])].map((id) => {
        const Icon = serviceSectionIcons[id] ?? Layers; const unavailable = profile.upcoming.includes(id);
        return <button key={id} type="button" disabled={unavailable} onClick={() => onSelect(id)} aria-current={section === id ? 'page' : undefined}
          title={unavailable ? t('services.workspace.upcoming') : undefined}
          className={`flex shrink-0 items-center gap-2 rounded-xl px-3 text-left text-sm transition ${compact ? 'py-2' : 'py-3'} ${orientation === 'side' ? 'xl:w-full' : ''} ${section === id ? 'bg-primary/15 font-semibold text-primary' : 'text-text-secondary hover:bg-white/5 hover:text-text-primary'} disabled:cursor-not-allowed disabled:opacity-40`}>
          <Icon size={17} aria-hidden="true" />{t(`dashboard.workspace.tabs.${id}`)}{unavailable && <span className="ml-auto text-[10px]">{t('services.workspace.soon')}</span>}
        </button>;
      })}
    </div>
  </nav>;
}
