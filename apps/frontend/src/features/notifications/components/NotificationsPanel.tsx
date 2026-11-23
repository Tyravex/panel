import { useEffect, useMemo, useState } from 'react';
import { Bell, BellOff, CheckCheck, CheckCircle2, LoaderCircle, RefreshCw, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { useNotifications } from '../hooks/useNotifications';
import { notificationDay, notificationPresentation } from '../lib/notificationPresentation';
import { highestNotificationSeverity, notificationStatusClasses } from '../lib/notificationStatus';
import { NotificationItem } from './NotificationItem';
import { Link } from 'react-router-dom';
import { NotificationFilters } from './NotificationFilters';
import { emptyNotificationFilters, filterNotifications, groupNotificationEntries } from '../lib/notificationEntries';

type NotificationsState = ReturnType<typeof useNotifications>;
export function NotificationsPanel({ state, headingId, onClose }: { state: NotificationsState; headingId: string; onClose: () => void }) {
  const { t } = useTranslation(); const label = (key: string) => t(`Navbar.Notifications.${key}`);
  const [filter, setFilter] = useState<'all' | 'unread'>('all'); const [limit, setLimit] = useState(30); const [now, setNow] = useState(Date.now);
  const [filters, setFilters] = useState(emptyNotificationFilters);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(timer); }, []);
  const unread = state.notifications.filter((item) => !item.read).length;
  const severity = highestNotificationSeverity(state.notifications.filter(item => !item.read).map(item => notificationPresentation(item).severity));
  const filtered = useMemo(() => filterNotifications(state.notifications.filter(item => filter === 'all' || !item.read), filters), [state.notifications, filter, filters]);
  const visible = filtered.slice(0, limit);
  const groups = (['today', 'yesterday', 'earlier'] as const).map((id) => ({ id, notifications: visible.filter((item) => notificationDay(item.createdAt, now) === id) }));
  return <>
    <header className="border-b border-border-subtle p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3"><div className={`rounded-xl border p-2.5 ${unread ? notificationStatusClasses[severity].icon : 'border-border-subtle text-text-secondary'}`}><Bell size={19} aria-hidden="true" /></div>
          <div><h2 id={headingId} className="font-semibold text-text-primary">{label('title')}</h2><p className="mt-0.5 text-xs text-text-secondary">{unread ? t('Navbar.Notifications.unreadCount', { count: unread }) : label('caughtUp')}</p></div>
        </div>
        <button type="button" data-notification-close aria-label={label('close')} onClick={onClose} className="rounded-lg p-1.5 text-text-secondary hover:bg-white/5 hover:text-text-primary"><X size={17} /></button>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex gap-1 rounded-xl border border-border-subtle bg-background/50 p-1" role="group" aria-label={label('filter')}>
          {(['all', 'unread'] as const).map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => { setFilter(value); setLimit(30); }} className={`rounded-lg px-3 py-1.5 text-xs font-medium ${filter === value ? 'bg-primary/15 text-primary' : 'text-text-secondary hover:text-text-primary'}`}>{label(value === 'all' ? 'all' : 'unread')}{value === 'unread' && unread > 0 && <span className="ml-1.5 tabular-nums">{unread}</span>}</button>)}
        </div>
        <button type="button" disabled={!unread || state.loading || state.markingAll || !!state.pendingIds.length} onClick={() => void state.markAllAsReadHandler()} className="inline-flex items-center gap-1.5 text-xs font-medium text-primary disabled:cursor-not-allowed disabled:opacity-40">
          {state.markingAll ? <LoaderCircle size={14} className="animate-spin" /> : <CheckCheck size={15} />}{label('markAll')}
        </button>
      </div>
      <div className="mt-3"><NotificationFilters value={filters} onChange={value => { setFilters(value); setLimit(30); }} /></div>
    </header>
    {state.error && <div role="alert" className="flex items-center justify-between gap-3 border-b border-border-subtle bg-rose-400/5 px-4 py-3 text-xs text-rose-300"><p>{label(state.error === 'load' ? 'loadError' : 'readError')}</p><button type="button" disabled={state.loading} onClick={() => void state.refresh()} className="shrink-0 font-semibold underline">{label(state.error === 'load' ? 'retry' : 'refresh')}</button></div>}
    <div className="min-h-24 flex-1 overflow-y-auto overscroll-contain" aria-busy={state.loading}>
      {state.loading && !state.notifications.length ? <div role="status" className="flex items-center justify-center gap-2 p-10 text-sm text-text-secondary"><LoaderCircle size={18} className="animate-spin" />{label('loading')}</div>
        : visible.length ? groups.filter((group) => group.notifications.length).map((group) => <section key={group.id} aria-label={label(group.id)}>
          <h3 className="border-b border-border-subtle/50 bg-background/35 px-4 py-2 text-[10px] font-semibold uppercase tracking-widest text-text-secondary">{label(group.id)}</h3>
          <ul>{groupNotificationEntries(group.notifications).map(({ notification, ids, count }) => <NotificationItem key={notification.id} notification={notification} groupCount={count} now={now} pending={ids.some(id => state.pendingIds.includes(id))} disabled={state.markingAll} onRead={async () => { await Promise.all(ids.map(id => state.markAsReadHandler(id))); }} onNavigate={onClose} />)}</ul>
        </section>) : !state.error && <div className="flex flex-col items-center gap-3 px-6 py-10 text-center"><div className="rounded-2xl border border-border-subtle bg-white/[0.03] p-4 text-primary">{filter === 'unread' ? <CheckCircle2 size={26} /> : <BellOff size={26} />}</div><p className="text-sm font-semibold">{label(filter === 'unread' ? 'caughtUp' : 'noNotifications')}</p><p className="max-w-xs text-xs leading-5 text-text-secondary">{label(filter === 'unread' ? 'caughtUpDescription' : 'emptyDescription')}</p></div>}
      {filtered.length > limit && <button type="button" onClick={() => setLimit(limit + 30)} className="w-full border-t border-border-subtle px-4 py-3 text-xs font-medium text-primary hover:bg-white/5">{label('showMore')}</button>}
    </div>
    <footer className="flex items-center justify-between gap-3 border-t border-border-subtle bg-background/25 px-4 py-3 text-[11px] text-text-secondary">
      <Link to="/notifications" onClick={onClose} className="text-primary">{label('historyTitle')}</Link>
      <span className="inline-flex items-center gap-1.5"><span className={`size-1.5 rounded-full ${state.connection === 'live' ? 'bg-emerald-400' : state.connection === 'offline' ? 'bg-amber-400' : 'bg-slate-500'}`} />{label(state.connection === 'live' ? 'live' : state.connection === 'offline' ? 'offline' : 'connecting')}</span>
      <button type="button" disabled={state.loading} onClick={() => void state.refresh()} className="inline-flex items-center gap-1.5 hover:text-text-primary disabled:opacity-40"><RefreshCw size={12} className={state.loading ? 'animate-spin' : ''} />{label('refresh')}</button>
    </footer>
  </>;
}
