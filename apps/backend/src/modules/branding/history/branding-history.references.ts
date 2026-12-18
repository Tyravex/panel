import type { Prisma } from '@prisma/client';

/** Read under the branding advisory lock so cleanup cannot race a save or restore. */
export async function brandingProtectedAssetReferences(
  tx: Prisma.TransactionClient,
): Promise<{ logo: string[]; icon: string[]; background: string[] }> {
  const select = {
    logoHash: true,
    iconHash: true,
    loginBackgroundHash: true,
  } as const;
  const [current, history] = await Promise.all([
    tx.panelBrandingSettings.findUnique({ where: { id: 1 }, select }),
    // Historical snapshots are restorable, so none may be excluded by pagination or age.
    tx.panelBrandingHistory.findMany({ select }),
  ]);
  const rows = [...history, ...(current ? [current] : [])];
  const values = (field: keyof typeof select) => [
    ...new Set(rows.flatMap((row) => (row[field] ? [row[field]] : []))),
  ];
  return {
    logo: values('logoHash'),
    icon: values('iconHash'),
    background: values('loginBackgroundHash'),
  };
}
