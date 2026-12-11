import type { ServiceSummary } from "@shared/types";

import { api } from '@/shared/api/client';

export interface ServiceCategory {
  key: string;
  name: string;
}

export type UserService = ServiceSummary;

export type ServiceInstallJobStatus =
  | 'PENDING'
  | 'DISPATCHING'
  | 'QUEUED'
  | 'RUNNING';

export interface ActiveServiceInstallJob {
  outcomeUnknown?: boolean;
  canReconcile?: boolean;
  id: string;
  type: 'INSTALL' | 'START' | 'STOP' | 'RESTART';
  status: ServiceInstallJobStatus;
  progress: number;
  createdAt: string;
}

export const getUserServices = async (): Promise<UserService[]> => {
  const response = await api.get<UserService[]>('/services');
  return response.data;
};

export const getUserService = async (
  serviceId: string,
): Promise<UserService> => {
  const response = await api.get<UserService>(
    `/services/${encodeURIComponent(serviceId)}`,
  );

  return response.data;
};

export const getActiveServiceInstallJob = async (
  serviceId: string,
): Promise<ActiveServiceInstallJob | null> => {
  const response = await api.get<ActiveServiceInstallJob | null | '' | undefined>(
    `/services/${encodeURIComponent(serviceId)}/jobs/active`,
  );

  // An empty HTTP body is returned by Axios as an empty string.
  return response.data === '' ? null : response.data ?? null;
};

export const createServiceInstallJob = async (
  serviceId: string,
): Promise<{ id: string }> => {
  const response = await api.post<{ id: string }>(
    `/services/${encodeURIComponent(serviceId)}/jobs`,
    { type: 'INSTALL' },
  );

  return response.data;
};

export type ServicePowerAction = 'START' | 'STOP' | 'RESTART' | 'KILL';
export const requestServicePower = async (serviceId: string, action: ServicePowerAction): Promise<void> => {
  await api.post(`/services/${encodeURIComponent(serviceId)}/jobs/power`, { action });
};

export const reconcileServicePower = async (serviceId: string): Promise<void> => {
  await api.post(`/services/${encodeURIComponent(serviceId)}/jobs/reconcile`);
};
