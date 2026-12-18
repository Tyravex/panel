import type { Prisma } from '@prisma/client';
import { presentBranding, type BrandingRow } from '../branding-presentation';

export function brandingHistoryData(row: BrandingRow | null) {
  const value = presentBranding(row);
  return {
    panelName: value.panelName,
    shortName: value.shortName,
    logoHash: value.logoHash,
    iconHash: value.iconHash,
    loginBackgroundHash: value.loginBackgroundHash,
    loginBackgroundDim: value.loginBackgroundDim,
    footerLinks: value.footerLinks.map((link) => ({ ...link })),
    brandingUpdatedAt: row?.updatedAt ?? null,
  };
}

/** Called in the same transaction and advisory lock as the branding CAS write. */
export async function recordBrandingHistory(
  tx: Prisma.TransactionClient,
  previous: BrandingRow | null,
  current: BrandingRow & { updatedAt: Date },
  actorId: number,
  restoredFromId?: string,
) {
  if (!(await tx.panelBrandingHistory.findFirst({ select: { id: true } }))) {
    // Existing installations keep their previous identity; fresh installations keep defaults.
    await tx.panelBrandingHistory.create({
      data: {
        ...brandingHistoryData(previous),
        reason: 'INITIAL',
        createdAt:
          previous?.updatedAt ?? new Date(current.updatedAt.getTime() - 1),
      },
    });
  }
  await tx.panelBrandingHistory.create({
    data: {
      ...brandingHistoryData(current),
      actorId,
      reason: restoredFromId ? 'RESTORE' : 'UPDATE',
      restoredFromId: restoredFromId ?? null,
      createdAt: current.updatedAt,
    },
  });
}
