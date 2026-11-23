import { useTranslation } from 'react-i18next';
import type { NotificationFiltersValue } from '../lib/notificationEntries';
export function NotificationFilters({ value, onChange }: { value: NotificationFiltersValue; onChange: (value: NotificationFiltersValue) => void }) {
  const { t } = useTranslation();
  const tr = (key: string) => t(`Navbar.Notifications.${key}`);
  const style = 'min-w-0 rounded-lg border border-border-subtle bg-background px-3 py-2 text-xs text-text-primary';
  return <div className="grid gap-2 sm:grid-cols-2">
    <select aria-label={tr('filterStatus')} value={value.status} onChange={event => onChange({ ...value, status: event.target.value })} className={style}>
      {['all', 'unread', 'error', 'warning', 'success', 'info'].map(status => <option key={status} value={status}>{tr(`filter_${status}`)}</option>)}
    </select>
    <input type="search" aria-label={tr('filterService')} placeholder={tr('filterService')} value={value.serviceId} onChange={event => onChange({ ...value, serviceId: event.target.value.trim() })} className={style} />
    <input type="search" aria-label={tr('search')} placeholder={tr('search')} value={value.q} onChange={event => onChange({ ...value, q: event.target.value })} className={`${style} sm:col-span-2`} />
  </div>;
}
