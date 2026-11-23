export type NotificationSeverity = 'success' | 'error' | 'warning' | 'info';
export function outcomeSeverity(status: string): NotificationSeverity {
  return status === 'COMPLETED' ? 'success' : status === 'FAILED' ? 'error' : ['SKIPPED', 'UNKNOWN'].includes(status) ? 'warning' : 'info';
}
export const notificationStatusClasses = {
  success: { icon: 'border-emerald-400/25 bg-emerald-400/10 text-emerald-400', text: 'text-emerald-400', badge: 'bg-emerald-500' },
  error: { icon: 'border-rose-400/25 bg-rose-400/10 text-rose-400', text: 'text-rose-400', badge: 'bg-rose-500' },
  warning: { icon: 'border-amber-400/25 bg-amber-400/10 text-amber-400', text: 'text-amber-400', badge: 'bg-amber-500' },
  info: { icon: 'border-sky-400/25 bg-sky-400/10 text-sky-400', text: 'text-sky-400', badge: 'bg-sky-500' },
} as const;
export function highestNotificationSeverity(values: NotificationSeverity[]): NotificationSeverity {
  const priority: NotificationSeverity[] = ['error', 'warning', 'success', 'info'];
  return priority.find(value => values.includes(value)) ?? 'info';
}
