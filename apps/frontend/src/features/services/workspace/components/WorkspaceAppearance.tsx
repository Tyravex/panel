import { Link } from 'react-router-dom';
import { Columns2, PanelTop, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkspacePreferences } from '../preferences/useWorkspacePreferences';

export function WorkspaceAppearance({ preferences, onChange, onReset }: {
  preferences: WorkspacePreferences; onChange: (value: Partial<WorkspacePreferences>) => void; onReset: () => void;
}) {
  const { t } = useTranslation(); const label = (key: string) => t(`services.workspace.appearance.${key}`);
  return <details className="relative z-20">
    <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-2 text-sm hover:border-primary/40 focus-visible:outline focus-visible:outline-primary"><SlidersHorizontal size={16} />{label('title')}</summary>
    <div className="absolute right-0 mt-2 w-[min(320px,calc(100vw-3rem))] space-y-4 rounded-2xl border border-border-subtle bg-surface p-4 shadow-2xl">
      <fieldset><legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-secondary">{label('navigation')}</legend>
        <div className="grid grid-cols-2 gap-2">{(['side', 'top'] as const).map((mode) => {
          const Icon = mode === 'side' ? Columns2 : PanelTop;
          return <button type="button" key={mode} aria-pressed={preferences.navigation === mode} onClick={() => onChange({ navigation: mode })}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm ${preferences.navigation === mode ? 'border-primary/50 bg-primary/10 text-primary' : 'border-border-subtle'}`}><Icon size={18} />{label(mode)}</button>;
        })}</div>
      </fieldset>
      {(['showResources', 'compact', 'advanced'] as const).map((key) => <label key={key} className="flex cursor-pointer items-center justify-between gap-3 text-sm"><span>{label(key)}</span><input type="checkbox" checked={preferences[key]} onChange={(event) => onChange({ [key]: event.target.checked })} className="size-4 accent-primary" /></label>)}
      <Link to="/settings?tab=appearance" className="block text-sm text-primary">{t('services.appearanceProfile.title')}</Link>
      <p className="text-xs leading-5 text-text-secondary">{label('local')}</p>
      <button type="button" onClick={onReset} className="text-sm text-primary">{label('reset')}</button>
    </div>
  </details>;
}
