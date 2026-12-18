/** Public lifecycle state; read flags remain on the recipient's notification, not the shared incident. */
export const notificationIncidentProjection = {
  select: {
    id: true,
    active: true,
    acknowledgedById: true,
    acknowledgedAt: true,
    acknowledgementNote: true,
    acknowledgementVersion: true,
  },
} as const;
