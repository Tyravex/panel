import { BotAvatar } from './BotAvatar';
import { ArtworkBackdrop } from '@/features/artwork/preview/ArtworkBackdrop';
import { useServiceArtwork } from '@/features/artwork/ServiceArtworkPicker';
import { artworkUrl } from '@/features/artwork/artwork.api';
import { Globe, Settings2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ServiceStatus } from '../../components/ServiceStatus';
import type { WorkspaceProfile } from '../profiles/workspaceProfiles';
import type { WorkspaceService } from '../service-workspace.types';
import { WorkspaceAppearance } from './WorkspaceAppearance';
import type { WorkspacePreferences } from '../preferences/useWorkspacePreferences';

export function ServiceWorkspaceHeader({ service, profile, preferences, onChange, onReset, actions, supportAction, runtimeRunning }: {
  service: WorkspaceService; profile: WorkspaceProfile; preferences: WorkspacePreferences;
  onChange: (patch: Partial<WorkspacePreferences>) => void; onReset: () => void;
  actions?: ReactNode; supportAction?: ReactNode; runtimeRunning?: boolean;
}) {
  const { t } = useTranslation(); const Icon = profile.icon;
  const artwork=useServiceArtwork(service.id).data?.effective;
  return <header className="relative rounded-2xl border border-border-subtle bg-gradient-to-r from-primary/10 via-surface to-surface">
    <ArtworkBackdrop assetId={artwork?.bannerAssetId}/>
    <div className={`relative flex flex-wrap items-center justify-between gap-4 ${preferences.compact ? 'p-4' : 'p-5 sm:p-6'}`}>
      <div className="flex min-w-0 items-center gap-4">
        <div className={`relative flex size-14 shrink-0 items-center justify-center rounded-2xl border ${profile.color}`}>{artwork?.iconAssetId?<img src={artworkUrl(artwork.iconAssetId)} alt="" className="size-full rounded-2xl object-cover"/>:<Icon size={28} aria-hidden="true" />}{['discord', 'telegram'].includes(profile.id) && <BotAvatar serviceId={service.id} running={runtimeRunning === true}/>}</div>
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">{t(`services.workspace.profiles.${profile.id}.title`)}</p>
          <h1 className="break-words text-2xl font-bold text-text-primary">{service.name}</h1>
          <p className="text-xs text-text-secondary">{service.egg?.name ?? service.category?.name ?? t(`services.workspace.profiles.${profile.id}.title`)}</p>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-3 lg:items-end">
      <div className="flex flex-wrap items-center gap-2">
        <ServiceStatus kind="installation" status={service.installStatus} />
        <Link to={`/services/${service.id}/domains`} title={t('domains.title')} aria-label={t('domains.title')} className="rounded-xl border border-border-subtle bg-surface p-2.5 text-text-secondary hover:text-primary"><Globe size={17}/></Link>
        {runtimeRunning !== undefined && <ServiceStatus kind="runtime" status={runtimeRunning ? 'online' : 'offline'} />}
        <Link to={`/services/${service.id}/configuration`} title={t('services.configuration.action')} aria-label={t('services.configuration.action')} className="rounded-xl border border-border-subtle bg-surface p-2.5 text-text-secondary hover:text-primary"><Settings2 size={17} /></Link>
        <WorkspaceAppearance preferences={preferences} onChange={onChange} onReset={onReset} />
        {supportAction}
      </div>
      {actions}
      </div>
    </div>
    <p className="relative border-t border-border-subtle/70 px-5 py-3 text-xs leading-5 text-text-secondary">{t(`services.workspace.profiles.${profile.id}.description`)}</p>
  </header>;
}
