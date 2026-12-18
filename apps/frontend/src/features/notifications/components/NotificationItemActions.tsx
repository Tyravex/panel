import { Menu, MenuButton, MenuItems, MenuItem } from "@headlessui/react";
import {
  Check,
  EllipsisVertical,
  ExternalLink,
  Info,
  LoaderCircle,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

export function NotificationItemActions({
  title,
  read,
  pending,
  disabled,
  expanded,
  href,
  openLabel,
  onRead,
  onUnread,
  onDetails,
  onNavigate,
}: {
  title: string;
  read: boolean;
  pending: boolean;
  disabled: boolean;
  expanded: boolean;
  href: string | null;
  openLabel: string;
  onRead: () => void;
  onUnread?: () => void;
  onDetails: () => void;
  onNavigate: () => void;
}) {
  const { t } = useTranslation();
  const tr = (key: string) => t(`Navbar.Notifications.${key}`);
  const itemClass =
    "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs data-focus:bg-primary/10 data-focus:text-primary data-disabled:opacity-40";
  return (
    <Menu as="div" className="relative shrink-0 self-start">
      <MenuButton
        aria-label={t("Navbar.Notifications.timeline.actions", { title })}
        className="flex size-7 items-center justify-center rounded-lg text-text-secondary hover:bg-white/5 hover:text-text-primary focus-visible:outline focus-visible:outline-primary"
      >
        {pending ? (
          <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />
        ) : (
          <EllipsisVertical size={15} aria-hidden="true" />
        )}
      </MenuButton>
      {/* Keep focus inside the bell dialog; a portal would trigger its outside-click dismissal. */}
      <MenuItems
        modal={false}
        portal={false}
        className="absolute right-0 top-8 z-20 w-48 max-w-[calc(100vw-100px)] rounded-xl border border-border-subtle bg-surface p-1 shadow-xl focus:outline-none"
      >
        <MenuItem>
          <button type="button" onClick={onDetails} className={itemClass}>
            <Info size={14} aria-hidden="true" />
            {tr(expanded ? "timeline.hideDetails" : "timeline.details")}
          </button>
        </MenuItem>
        <MenuItem disabled={(read && !onUnread) || pending || disabled}>
          <button
            type="button"
            disabled={(read && !onUnread) || pending || disabled}
            onClick={read ? onUnread : onRead}
            className={itemClass}
          >
            <Check size={14} aria-hidden="true" />
            {tr(
              read && onUnread
                ? "context.markUnread"
                : read
                  ? "read"
                  : "markRead",
            )}
          </button>
        </MenuItem>
        {href && (
          <MenuItem>
            <Link to={href} onClick={onNavigate} className={itemClass}>
              <ExternalLink size={14} aria-hidden="true" />
              {openLabel}
            </Link>
          </MenuItem>
        )}
      </MenuItems>
    </Menu>
  );
}
