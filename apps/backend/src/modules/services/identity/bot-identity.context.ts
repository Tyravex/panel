export interface BotIdentityContext {
  userId: number | null;
  installStatus: string;
  updatedAt?: Date;
  category: { key: string };
  eggConfiguration?: { updatedAt?: Date } | null;
}
export function botIdentityRevision(service: BotIdentityContext): string {
  return JSON.stringify([
    service.userId,
    service.installStatus,
    service.category.key,
    service.updatedAt?.getTime(),
    service.eggConfiguration?.updatedAt?.getTime(),
  ]);
}
export function botIdentityServicePrefix(serviceId: string): string {
  return `${JSON.stringify([serviceId]).slice(0, -1)},`;
}
