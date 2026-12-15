import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/app/store/auth.store';
import { getApiErrorMessage } from '@/shared/lib/errors/getApiErrorMessage';
import { useNotificationStore } from '../model/notifications.store';
import { getNotificationHistory } from '../api/history.api';
import { markAsRead } from '../api/notifications.api';
import { emptyNotificationFilters, groupNotificationEntries } from '../lib/notificationEntries';
import { NotificationFilters } from '../components/NotificationFilters';
import { NotificationItem } from '../components/NotificationItem';

export function NotificationHistory() {
  const { t } = useTranslation(), tr = (key: string) => t(`Navbar.Notifications.${key}`);
  const userId = useAuthStore(state => state.user?.id), version = useAuthStore(state => state.sessionVersion);
  const [filters, setFilters] = useState(emptyNotificationFilters), [debounced, setDebounced] = useState(filters);
  const [cursor, setCursor] = useState<number | undefined>(), [previous, setPrevious] = useState<(number | undefined)[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timeout = setTimeout(() => { setCursor(undefined); setPrevious([]); setDebounced(filters); }, 300); return () => clearTimeout(timeout); }, [filters]);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(timer); }, []);
  const query = useQuery({ queryKey: ['notification-history', userId, version, debounced, cursor], enabled: userId !== undefined, retry: false,
    queryFn: ({ signal }) => getNotificationHistory(debounced, cursor, signal),
  });
  async function read(ids: number[]) {
    setBusy(true); setError('');
    try {
      await Promise.all(ids.map(id => markAsRead(id)));
      const current = useAuthStore.getState();
      if (current.user?.id !== userId || current.sessionVersion !== version) return;
      if (useNotificationStore.getState().ownerKey === `${userId}:${version}`) useNotificationStore.getState().markRead(ids);
      await query.refetch();
    } catch (reason) { setError(getApiErrorMessage(reason)); }
    finally { setBusy(false); }
  }
  const button = 'rounded-xl border border-border-subtle px-4 py-2 text-sm disabled:opacity-40';
  return <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
    <header className="space-y-2"><h1 className="text-2xl font-bold">{tr('historyTitle')}</h1><p className="text-sm text-text-secondary">{tr('historyDescription')}</p><Link to="/settings" className="inline-block text-sm text-primary">{tr('settingsTitle')}</Link></header>
    <section className="rounded-2xl border border-border-subtle bg-surface p-4"><NotificationFilters value={filters} onChange={setFilters} /></section>
    {error && <p role="alert" className="text-rose-400">{error}</p>}
    {query.isPending ? <p role="status">{tr('loading')}</p> : query.isError ? <div role="alert">{tr('loadError')} <button className="text-primary" onClick={() => void query.refetch()}>{tr('retry')}</button></div> : <>
      <ul className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">{groupNotificationEntries(query.data.items).map(({ notification, ids, count }) => <NotificationItem key={notification.id} notification={notification} groupCount={count} now={now} pending={busy} disabled={busy} onRead={() => read(ids)} onNavigate={() => {}} />)}</ul>
      {!query.data.items.length && <p>{tr('noResults')}</p>}
      <nav aria-label={tr('pagination')} className="flex items-center justify-between gap-3"><button className={button} disabled={!previous.length || busy || query.isFetching} onClick={() => { setCursor(previous[previous.length - 1]); setPrevious(previous.slice(0, -1)); }}>{tr('previous')}</button><span className="text-sm text-text-secondary">{tr('page')} {previous.length + 1}</span><button className={button} disabled={!query.data.nextCursor || busy || query.isFetching} onClick={() => { setPrevious([...previous, cursor]); setCursor(query.data.nextCursor!); }}>{tr('next')}</button></nav>
    </>}
  </main>;
}
