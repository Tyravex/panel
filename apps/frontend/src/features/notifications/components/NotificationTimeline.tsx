import { useTranslation } from "react-i18next";
import type { Notification } from "../model/notifications.store";
import type { NotificationAudienceFilter } from "../lib/notificationEntries";
import { notificationTimelineGroups } from "../lib/notificationTimeline";
import { NotificationItem } from "./NotificationItem";

export function NotificationTimeline({
  notifications,
  now,
  pendingIds,
  disabled,
  onRead,
  onUnread,
  onNavigate,
  audience = "all",
  history = false,
}: {
  notifications: Notification[];
  now: number;
  pendingIds: number[];
  disabled: boolean;
  onRead: (notification: Notification, ids: number[]) => Promise<void>;
  onUnread?: (ids: number[]) => Promise<void>;
  onNavigate: () => void;
  audience?: NotificationAudienceFilter;
  history?: boolean;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="space-y-3 px-3 py-3">
      {notificationTimelineGroups(notifications, now, history).map((group) => {
        const heading =
          group.day === "earlier"
            ? group.date.toLocaleDateString(
                i18n.resolvedLanguage ?? i18n.language ?? "en",
                { day: "numeric", month: "long", year: "numeric" },
              )
            : t(`Navbar.Notifications.${group.day}`);
        return (
          <section key={group.key} aria-label={heading}>
            <h3 className="mb-1.5 inline-flex rounded-md bg-background/70 px-2 py-1 text-[10px] font-semibold text-text-secondary">
              {heading}
            </h3>
            <ul className="space-y-1">
              {group.entries.map(({ notification, ids, allIds, count }) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  groupCount={count}
                  now={now}
                  pending={ids.some((id) => pendingIds.includes(id))}
                  disabled={disabled}
                  onRead={() => onRead(notification, ids)}
                  onUnread={onUnread ? () => onUnread(allIds) : undefined}
                  onNavigate={onNavigate}
                  audience={audience}
                  history={history}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
