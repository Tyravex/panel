import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  normalizeNotificationPreferences,
  notificationEventEnabled,
  notificationChannelEnabled,
  isNotificationQuietTime,
} from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { toast } from "@/shared/ui/toast";
import { parseNotification } from "../model/notifications.store";
import { useNotificationPreferencesStore } from "../model/notificationPreferences.store";
import { notificationPresentation } from "../lib/notificationPresentation";
import {
  canDisplayNotification,
  notificationContext,
} from "../lib/notificationContext";
import { playNotificationSound } from "../lib/notificationSound";
import { usePrivacyMode } from "@/shared/privacy/model/privacyMode.store";
import { claimNotificationDelivery } from "../lib/notificationDeliveryClaim";

export function useNotificationDelivery() {
  const { t } = useTranslation();
  const userId = useAuthStore((state) => state.user?.id),
    version = useAuthStore((state) => state.sessionVersion);
  useEffect(() => {
    if (userId === undefined) return;
    const ownerKey = `${userId}:${version}`;
    const listener = async (event: Event) => {
      const state = useAuthStore.getState();
      if (state.user?.id !== userId || state.sessionVersion !== version) return;
      const notification = parseNotification(
        (event as CustomEvent<unknown>).detail,
      );
      if (
        !notification ||
        (notification.read && !notification.reminderCount) ||
        notification.resolvedAt ||
        !canDisplayNotification(notification, state.user?.permissions)
      )
        return;
      const preferences = useNotificationPreferencesStore.getState();
      // Do not display unsolicited toasts while the current account's preferences are unknown.
      if (preferences.ownerKey !== ownerKey) return;
      const metadata = notificationContext(notification),
        presentation = notificationPresentation(notification);
      const settings = normalizeNotificationPreferences(
        metadata.audience === "ADMIN"
          ? preferences.administrativePreferences
          : {
              ...preferences.preferences,
              showSuccess: preferences.showSuccess,
            },
      );
      const enabled = notificationEventEnabled(settings, {
        ...metadata,
        severity: presentation.severity,
      });
      const delivery = notification.delivery ?? {
        panel:
          notificationChannelEnabled(settings, metadata, "panel") && enabled,
        toast:
          notificationChannelEnabled(settings, metadata, "toast") && enabled,
        sound:
          notificationChannelEnabled(settings, metadata, "sound") && enabled,
      };
      const options = notification.delivery?.options ?? settings;
      if (isNotificationQuietTime(options.quietHours)) return;
      if (
        !(await claimNotificationDelivery(
          ownerKey,
          notification.id,
          notification.deliveryRevision ?? notification.occurrences ?? 1,
        ))
      )
        return;
      if (
        useAuthStore.getState().user?.id !== userId ||
        useAuthStore.getState().sessionVersion !== version
      )
        return;
      if (delivery.sound) playNotificationSound(options.sound);
      if (!delivery.toast) return;
      const title = presentation.namespace
        ? t(presentation.titleKey, { ns: presentation.namespace })
        : t(`Navbar.Notifications.${presentation.titleKey}`);
      const description = presentation.descriptionKey
        ? presentation.namespace
          ? t(presentation.descriptionKey, { ns: presentation.namespace })
          : t(`Navbar.Notifications.${presentation.descriptionKey}`)
        : notification.content;
      const hideContent =
        options.hideContent || usePrivacyMode.getState().enabled;
      toast[
        presentation.severity === "critical" ? "error" : presentation.severity
      ](title, {
        id: `notification:${ownerKey}:${notification.id}`,
        ...(hideContent ? {} : { description }),
        ...(!hideContent && metadata.resourceId && !options.hideTechnicalDetails
          ? {
              context: {
                id: metadata.resourceId,
                name: options.hideServiceName
                  ? undefined
                  : (metadata.resourceName ?? undefined),
              },
            }
          : {}),
      });
    };
    window.addEventListener("tyravex:notification", listener);
    return () => window.removeEventListener("tyravex:notification", listener);
  }, [userId, version, t]);
}
