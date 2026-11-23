import { useEffect, useId, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/app/store/auth.store';
import { useNotifications } from '@/features/notifications/hooks/useNotifications';
import { NotificationsPanel } from '@/features/notifications/components/NotificationsPanel';

export const NotificationsDropdown = () => {
  const state = useNotifications(); const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false); const root = useRef<HTMLDivElement>(null); const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId(); const headingId = useId(); const userId = useAuthStore((value) => value.user?.id);
  const unread = state.notifications.filter((item) => !item.read).length;
  useEffect(() => { setIsOpen(false); }, [userId]);
  useEffect(() => {
    if (!isOpen) return;
    root.current?.querySelector<HTMLButtonElement>('[data-notification-close]')?.focus();
    const outside = (event: PointerEvent | FocusEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setIsOpen(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setIsOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside); document.addEventListener('focusin', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', outside); document.removeEventListener('keydown', escape); };
  }, [isOpen]);
  const close = () => { setIsOpen(false); trigger.current?.focus(); };
  return <div ref={root} className="relative">
    <button ref={trigger} type="button" aria-label={t('Navbar.Notifications.trigger', { count: unread })} aria-expanded={isOpen} aria-controls={panelId} aria-haspopup="dialog"
      onClick={() => { if (!isOpen) void state.refresh(); setIsOpen(!isOpen); }} className={`relative flex size-10 items-center justify-center rounded-xl border transition-colors focus-visible:outline focus-visible:outline-primary ${isOpen ? 'border-primary/25 bg-primary/10 text-primary' : 'border-transparent text-text-secondary hover:bg-white/5 hover:text-text-primary'}`}>
      <Bell size={21} aria-hidden="true" />
      {unread > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-surface bg-rose-500 px-1 text-[9px] font-bold leading-none text-white">{unread > 99 ? '99+' : unread}</span>}
    </button>
    {isOpen && <div id={panelId} role="dialog" aria-labelledby={headingId} className="fixed inset-x-3 top-20 z-50 flex max-h-[calc(100dvh-112px)] flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-2xl shadow-black/40 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-3 sm:w-[440px]">
      <NotificationsPanel state={state} headingId={headingId} onClose={close} />
    </div>}
  </div>;
};
