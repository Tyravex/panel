import {
  NOTIFICATION_CHANNELS,
  type NotificationMetadata,
  type ResolvedNotificationPreferences,
} from "./notification.types";
import type {
  AlertManagementConfiguration,
  AlertRulePolicy,
} from "./alert-management.types";
import {
  isNotificationQuietTime,
  notificationEventEnabled,
  notificationChannelEnabled,
} from "./notification-preferences";

/** A silence suppresses delivery, not monitoring, incident state or retained history.
 * Critical mandatory alerts keep their center entry; external channels always require consent. */
export function alertChannelPolicy(
  metadata: NotificationMetadata,
  prefs: ResolvedNotificationPreferences,
  management: AlertManagementConfiguration,
  rule?: AlertRulePolicy,
  now = new Date(),
  maintenance = false,
) {
  const silenced = management.silences.some(
    (item) =>
      Date.parse(item.startsAt) <= now.getTime() &&
      now.getTime() < Date.parse(item.endsAt) &&
      (!item.event || item.event === metadata.eventKey) &&
      (!item.resourceId || item.resourceId === metadata.resourceId) &&
      (!item.category || item.category === metadata.category),
  );
  const expectedMaintenance =
    maintenance &&
    management.silenceExpectedMaintenance &&
    metadata.eventKey === "nodeOffline";
  const quiet = isNotificationQuietTime(prefs.quietHours, now);
  const enabled =
    notificationEventEnabled(prefs, metadata) && (!rule || rule.enabled);
  const channels = Object.fromEntries(
    NOTIFICATION_CHANNELS.map((channel) => {
      const policy =
        rule?.channels[metadata.severity]?.[channel] ??
        management.channels[metadata.severity]?.[channel] ??
        "inherit";
      if (channel === "panel") return [channel, true];
      return [
        channel,
        enabled &&
          notificationChannelEnabled(prefs, metadata, channel) &&
          policy !== "off" &&
          !silenced &&
          !expectedMaintenance &&
          (!(channel === "sound" || channel === "toast") || !quiet) &&
          (channel !== "email" || prefs.capabilities.emailReady) &&
          (channel !== "discord" || prefs.capabilities.discordReady),
      ];
    }),
  ) as Record<(typeof NOTIFICATION_CHANNELS)[number], boolean>;
  return { channels, silenced, quiet, maintenance: expectedMaintenance };
}
