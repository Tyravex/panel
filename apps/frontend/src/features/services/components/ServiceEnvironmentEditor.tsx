import { adminServicesApi, type AdminService } from '../api/adminServicesApi';
import { profileVariables } from '../profiles/profileSelection';
import { ServiceEnvironmentForm } from '../environment/ServiceEnvironmentForm';
import type { ServiceEnvironmentFormApi } from '../environment/types';

const environmentApi: ServiceEnvironmentFormApi = { load: (id) => adminServicesApi.environment(id), save: (id, values) => adminServicesApi.saveEnvironment(id, values) };

export const ServiceEnvironmentEditor = ({ service }: { service: AdminService }) =>
  <ServiceEnvironmentForm key={service.id} serviceId={service.id} api={environmentApi} variables={profileVariables(service.egg?.manifest, service.eggConfiguration?.profileId)} />;
