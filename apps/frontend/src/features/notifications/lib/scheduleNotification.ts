export interface ScheduleNotification {
  serviceId: string; serviceName: string; scheduleId?: string; scheduleName?: string;
  action: string; status: string; errorCode?: string | null;
}
export function parseScheduleNotification(content: string): ScheduleNotification | null {
  if (!content.startsWith('tyravex:schedule:v1:') || content.length > 3000) return null;
  try {
    const value = JSON.parse(content.slice('tyravex:schedule:v1:'.length));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const id = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);
    const name = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max;
    if (!id(value.serviceId) || !id(value.scheduleId) || !name(value.serviceName, 200) || !name(value.scheduleName, 100) ||
      !['RESTART', 'STOP', 'BACKUP'].includes(value.action) || !['COMPLETED', 'FAILED', 'SKIPPED', 'UNKNOWN'].includes(value.status) ||
      (value.errorCode != null && (typeof value.errorCode !== 'string' || !/^[A-Z_]{1,64}$/.test(value.errorCode)))) return null;
    return { serviceId: value.serviceId, serviceName: value.serviceName, scheduleId: value.scheduleId, scheduleName: value.scheduleName, action: value.action, status: value.status, errorCode: value.errorCode };
  } catch { return null; }
}
