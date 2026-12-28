import { create } from "zustand";

export type { NotificationRecord as Notification } from "@shared/types";
import type { NotificationRecord as Notification } from "@shared/types";
import type { NotificationSummary, NotificationAudience } from "@shared/types";
import {
  NOTIFICATION_AUDIENCES,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_SEVERITIES,
  NOTIFICATION_CHANNELS,
  normalizeNotificationMetadata,
  normalizeNotificationPreferences,
  validNotificationSoundPatch,
  validNotificationQuietHoursPatch,
} from "@shared/types";
import { notificationInstant } from "../lib/notificationContext";
export type NotificationConnection = "connecting" | "live" | "offline";

export function parseNotification(raw: unknown): Notification | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const id =
    typeof value.id === "string" && /^[0-9]+$/.test(value.id)
      ? Number(value.id)
      : value.id;
  if (
    typeof id !== "number" ||
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    typeof value.content !== "string" ||
    typeof value.createdAt !== "string" ||
    !Number.isFinite(Date.parse(value.createdAt)) ||
    (value.read !== undefined && typeof value.read !== "boolean")
  )
    return null;
  if (
    (value.audience !== undefined &&
      !(NOTIFICATION_AUDIENCES as readonly unknown[]).includes(
        value.audience,
      )) ||
    (value.category !== undefined &&
      !(NOTIFICATION_CATEGORIES as readonly unknown[]).includes(
        value.category,
      )) ||
    (value.severity !== undefined &&
      !(NOTIFICATION_SEVERITIES as readonly unknown[]).includes(value.severity))
  )
    return null;
  const result: Notification = {
    id,
    content:
      value.content.length > 16000
        ? value.content.slice(0, 16000) + "\u2026"
        : value.content,
    read: value.read === true,
    createdAt: new Date(value.createdAt).toISOString(),
  };
  if (value.isTest !== undefined) {
    if (typeof value.isTest !== "boolean") return null;
    result.isTest = value.isTest;
  }
  if (value.testChannel !== undefined && value.testChannel !== null) {
    if (
      !(NOTIFICATION_CHANNELS as readonly unknown[]).includes(value.testChannel)
    )
      return null;
    result.testChannel = value.testChannel as Notification["testChannel"];
  }
  if (
    [
      "audience",
      "category",
      "severity",
      "resourceType",
      "resourceId",
      "resourceName",
      "eventKey",
    ].some((key) => value[key] !== undefined)
  )
    Object.assign(result, normalizeNotificationMetadata(value));
  if (value.occurrences !== undefined) {
    if (
      !Number.isSafeInteger(value.occurrences) ||
      (value.occurrences as number) < 1
    )
      return null;
    result.occurrences = value.occurrences as number;
  }
  for (const key of [
    "deliveryRevision",
    "reminderCount",
    "supersededById",
  ] as const) {
    if (value[key] === undefined || value[key] === null) continue;
    if (
      !Number.isSafeInteger(value[key]) ||
      Number(value[key]) < (key === "reminderCount" ? 0 : 1)
    )
      return null;
    result[key] = value[key] as number;
  }
  if (
    typeof value.incidentId === "string" &&
    /^[A-Za-z0-9._:-]{1,100}$/.test(value.incidentId)
  )
    result.incidentId = value.incidentId;
  if (value.incident !== undefined && value.incident !== null) {
    const item = value.incident as Record<string, unknown>;
    if (
      typeof item !== "object" ||
      Array.isArray(item) ||
      typeof item.id !== "string" ||
      !/^[A-Za-z0-9._:-]{1,100}$/.test(item.id) ||
      typeof item.active !== "boolean" ||
      !Number.isSafeInteger(item.acknowledgementVersion) ||
      Number(item.acknowledgementVersion) < 0 ||
      (item.acknowledgedById !== null &&
        (!Number.isSafeInteger(item.acknowledgedById) ||
          Number(item.acknowledgedById) < 1)) ||
      (item.acknowledgedAt !== null &&
        (typeof item.acknowledgedAt !== "string" ||
          !Number.isFinite(Date.parse(item.acknowledgedAt)))) ||
      (item.acknowledgementNote !== null &&
        (typeof item.acknowledgementNote !== "string" ||
          item.acknowledgementNote.length > 500))
    )
      return null;
    result.incident = {
      id: item.id,
      active: item.active,
      acknowledgedById: item.acknowledgedById as number | null,
      acknowledgedAt: item.acknowledgedAt as string | null,
      acknowledgementNote: item.acknowledgementNote as string | null,
      acknowledgementVersion: Number(item.acknowledgementVersion),
    };
  }
  for (const key of ["lastOccurredAt", "resolvedAt"] as const) {
    if (value[key] === undefined) continue;
    if (key === "resolvedAt" && value[key] === null) {
      result.resolvedAt = null;
      continue;
    }
    if (
      typeof value[key] !== "string" ||
      !Number.isFinite(Date.parse(value[key]))
    )
      return null;
    result[key] = new Date(value[key]).toISOString();
  }
  if (
    value.relatedNotificationId !== undefined &&
    value.relatedNotificationId !== null
  ) {
    if (
      !Number.isSafeInteger(value.relatedNotificationId) ||
      (value.relatedNotificationId as number) < 1
    )
      return null;
    result.relatedNotificationId = value.relatedNotificationId as number;
  }
  if (value.delivery !== undefined) {
    const delivery = value.delivery as Record<string, unknown> | null;
    if (
      !delivery ||
      typeof delivery !== "object" ||
      Array.isArray(delivery) ||
      ["panel", "toast", "sound"].some(
        (key) => typeof delivery[key] !== "boolean",
      )
    )
      return null;
    result.delivery = {
      panel: delivery.panel === true,
      toast: delivery.toast === true,
      sound: delivery.sound === true,
    };
    if (delivery.options !== undefined) {
      const options = delivery.options as Record<string, unknown> | null;
      if (
        !options ||
        typeof options !== "object" ||
        typeof options.hideContent !== "boolean" ||
        !validNotificationSoundPatch(options.sound) ||
        !validNotificationQuietHoursPatch(options.quietHours)
      )
        return null;
      const resolved = normalizeNotificationPreferences(options);
      result.delivery.options = {
        hideContent: resolved.hideContent,
        hideServiceName: resolved.hideServiceName,
        hideTechnicalDetails: resolved.hideTechnicalDetails,
        sound: resolved.sound,
        quietHours: resolved.quietHours,
      };
    }
  }
  return result;
}

interface Store {
  ownerKey: string | null;
  notifications: Notification[];
  loading: boolean;
  error: "load" | "read" | null;
  connection: NotificationConnection;
  pendingIds: number[];
  markingAll: boolean;
  audience: NotificationAudience;
  contextVersion: number;
  summary: NotificationSummary | null;
  summaryStale: boolean;
  summaryPermissions: string;
  reset: (ownerKey: string | null) => void;
  merge: (notifications: Notification[]) => void;
  reconcile: (notifications: Notification[], baseline: Notification[]) => void;
  markRead: (ids: number[]) => void;
}

const initial = {
  notifications: [] as Notification[],
  loading: false,
  error: null,
  connection: "connecting" as const,
  pendingIds: [] as number[],
  markingAll: false,
  audience: "PERSONAL" as NotificationAudience,
  contextVersion: 0,
  summary: null as NotificationSummary | null,
  summaryStale: true,
  summaryPermissions: "",
};

export const useNotificationStore = create<Store>((set) => ({
  ...initial,
  ownerKey: null,
  reset: (ownerKey) =>
    set((state) => ({
      ...initial,
      ownerKey,
      contextVersion: state.contextVersion + 1,
    })),
  merge: (incoming) =>
    set((state) => {
      const entries = new Map(
        state.notifications.map((item) => [item.id, item]),
      );
      for (const item of incoming) {
        const previous = entries.get(item.id);
        // Repeated incidents reopen only on a newer occurrence; delayed snapshots cannot undo it.
        const currentOccurrence = previous?.occurrences ?? 1;
        const incomingOccurrence = item.occurrences ?? 1;
        const newer = !!previous && incomingOccurrence > currentOccurrence;
        const stale =
          !!previous &&
          (incomingOccurrence < currentOccurrence ||
            (item.deliveryRevision ?? 1) < (previous.deliveryRevision ?? 1) ||
            Date.parse(notificationInstant(item)) <
              Date.parse(notificationInstant(previous)));
        entries.set(
          item.id,
          stale
            ? previous
            : {
                ...item,
                ...(previous?.incident
                  ? {
                      incident: {
                        ...(item.incident &&
                        item.incident.acknowledgementVersion >=
                          previous.incident.acknowledgementVersion
                          ? item.incident
                          : previous.incident),
                        active:
                          previous.incident.active &&
                          (item.incident?.active ?? true),
                      },
                    }
                  : {}),
                read: newer ? item.read : item.read || previous?.read === true,
                ...(previous?.resolvedAt && !newer
                  ? { resolvedAt: previous.resolvedAt }
                  : {}),
              },
        );
      }
      return {
        notifications: [...entries.values()]
          .sort(
            (a, b) =>
              Date.parse(notificationInstant(b)) -
                Date.parse(notificationInstant(a)) || b.id - a.id,
          )
          .slice(0, 200),
      };
    }),
  reconcile: (incoming, baseline) => {
    // A successful HTTP snapshot is authoritative for authorization. Retain only live arrivals
    // newer than the request, so removed memberships do not leave private events in the cache.
    const captured = new Map(baseline.map((item) => [item.id, item]));
    const present = new Set(incoming.map((item) => item.id));
    const changed = new Set(
      useNotificationStore
        .getState()
        .notifications.filter((item) => captured.get(item.id) !== item)
        .map((item) => item.id),
    );
    set((state) => ({
      notifications: state.notifications.filter((item) => {
        const before = captured.get(item.id);
        return (
          present.has(item.id) ||
          !before ||
          (item.occurrences ?? 1) > (before.occurrences ?? 1) ||
          Date.parse(notificationInstant(item)) >
            Date.parse(notificationInstant(before))
        );
      }),
    }));
    useNotificationStore.getState().merge(incoming);
    // A confirmed snapshot can mark an existing occurrence unread in another session.
    // Preserve only rows that actually changed while this request was in flight.
    set((state) => ({
      notifications: state.notifications.map((item) => {
        const authoritative = incoming.find((row) => row.id === item.id);
        return authoritative && !changed.has(item.id)
          ? { ...item, read: authoritative.read }
          : item;
      }),
    }));
  },
  markRead: (ids) =>
    set((state) => {
      const selected = new Set(ids);
      return {
        notifications: state.notifications.map((item) =>
          selected.has(item.id) ? { ...item, read: true } : item,
        ),
      };
    }),
}));
