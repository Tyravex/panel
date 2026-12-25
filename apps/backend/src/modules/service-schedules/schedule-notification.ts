import type { ServiceScheduleRun } from '@prisma/client';

export function scheduleNotification(
  run: ServiceScheduleRun,
  status: string,
  serviceName: string,
  scheduleName: string,
  errorCode?: string | null,
) {
  // Versioned structured content preserves compatibility with the existing notification storage.
  return (
    'tyravex:schedule:v1:' +
    JSON.stringify({
      serviceId: run.serviceId,
      serviceName: serviceName.slice(0, 200),
      scheduleId: run.scheduleId,
      scheduleName: scheduleName.slice(0, 100),
      action: run.action,
      status,
      errorCode:
        errorCode && /^[A-Z_]{1,64}$/.test(errorCode) ? errorCode : null,
    })
  );
}
