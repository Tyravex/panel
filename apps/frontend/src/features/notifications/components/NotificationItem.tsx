import { useState } from 'react';
import { Bell, Check, Circle, ExternalLink, LoaderCircle, Package, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Notification } from '../model/notifications.store';
import { notificationPresentation, notificationTime } from '../lib/notificationPresentation';
import { notificationStatusClasses } from '../lib/notificationStatus';

export function NotificationItem({ notification, now, pending, disabled, onRead, onNavigate, groupCount = 1 }: {
  notification: Notification; now: number; pending: boolean; disabled: boolean;
  onRead: (id: number) => Promise<void>; onNavigate: () => void;
  groupCount?: number;
}) {
  const { t, i18n } = useTranslation(); const label = (key: string) => t(`Navbar.Notifications.${key}`);
  const [expanded, setExpanded] = useState(false);
  const presentation = notificationPresentation(notification);
  const colors = notificationStatusClasses[presentation.severity];
  const Icon = presentation.kind === 'installation' ? Package : presentation.kind === 'invitation' ? UserPlus : Bell;
  const time = notificationTime(notification.createdAt, i18n.resolvedLanguage ?? i18n.language ?? 'en', now);
  const title = presentation.namespace ? t(presentation.titleKey, { ns: presentation.namespace }) : label(presentation.titleKey);
  const content = presentation.descriptionKey ? (presentation.namespace ? t(presentation.descriptionKey, { ns: presentation.namespace }) : label(presentation.descriptionKey)) : notification.content;
  return <li className={`relative border-b border-border-subtle/70 px-4 py-4 last:border-0 ${notification.read ? '' : 'bg-primary/[0.06]'}`}>
    {!notification.read && <span aria-hidden="true" className="absolute inset-y-4 left-0 w-0.5 rounded-full bg-primary" />}
    <div className="flex gap-3">
      <div className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border ${colors.icon}`}><Icon size={17} aria-hidden="true" /></div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-start justify-between gap-3"><h3 className={`text-sm leading-5 ${notification.read ? 'font-medium text-text-secondary' : 'font-semibold text-text-primary'}`}>{title}</h3>
          {!notification.read && <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" aria-label={label('unread')} />}
        </div>
        {presentation.serviceName && <p className="break-words text-sm font-semibold text-text-primary">{presentation.serviceName}{presentation.serviceId && presentation.serviceId !== presentation.serviceName && <span className="break-all text-xs font-normal text-text-secondary"> — {presentation.serviceId}</span>}</p>}
        {presentation.reference && <p className="break-all font-mono text-[11px] text-text-secondary">{presentation.reference}</p>}
        {groupCount > 1 && <p className="text-xs font-medium text-primary">{t('Navbar.Notifications.repeated', { count: groupCount })}</p>}
        {presentation.action && <p className="break-words text-xs text-text-secondary">{presentation.scheduleName ? `${presentation.scheduleName} · ` : ''}{label(`action_${presentation.action}`)} · <span className={colors.text}>{label(`status_${presentation.status}`)}</span></p>}
        <p className={`break-words text-sm leading-6 text-text-secondary ${expanded ? 'whitespace-pre-wrap' : 'line-clamp-3'}`}>{content}</p>
        {presentation.errorCode && <p className="break-words text-xs text-text-secondary">{t(`services.live.errors.${presentation.errorCode}`, { defaultValue: label('scheduleReasonUnknown') })}</p>}
        {content.length > 160 && <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded} className="text-xs font-medium text-primary">{label(expanded ? 'less' : 'more')}</button>}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-text-secondary">
          <time dateTime={notification.createdAt} title={time.full} className="space-y-0.5"><span className="block">{time.text}</span><span className="block text-[10px]">{time.full}</span></time>
          {notification.read ? <span className="inline-flex items-center gap-1"><Check size={12} aria-hidden="true" />{label('read')}</span>
            : <button type="button" disabled={disabled || pending} onClick={() => void onRead(notification.id)} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-primary hover:bg-primary/10 disabled:opacity-40">
              {pending ? <LoaderCircle size={13} className="animate-spin" aria-hidden="true" /> : <Circle size={12} aria-hidden="true" />}{label('markRead')}
            </button>}
        </div>
        {presentation.href && <Link to={presentation.href} onClick={() => { void onRead(notification.id); onNavigate(); }} className="inline-flex items-center gap-1.5 pt-1 text-xs font-medium text-primary">{presentation.namespace ? t('open', { ns: presentation.namespace }) : label(presentation.action ? 'openScheduleHistory' : 'openService')}<ExternalLink size={12} aria-hidden="true" /></Link>}
      </div>
    </div>
  </li>;
}
