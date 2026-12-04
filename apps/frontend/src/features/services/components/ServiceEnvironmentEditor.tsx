import { adminServicesApi, type AdminService } from "../api/adminServicesApi";
import { profileVariables } from "../profiles/profileSelection";
import { ServiceEnvironmentForm } from "../environment/ServiceEnvironmentForm";
import type { ServiceEnvironmentFormApi } from "../environment/types";
import { environmentFileApi } from "../environment/api/environmentFileApi";
import { loadEnvironmentFile } from "../environment/api/loadEnvironmentFile";

const file = environmentFileApi(true);
const environmentApi: ServiceEnvironmentFormApi = {
  file,
  load: async (id) =>
    loadEnvironmentFile(id, await adminServicesApi.environment(id), file),
  save: (id, values) => adminServicesApi.saveEnvironment(id, values),
};

export const ServiceEnvironmentEditor = ({
  service,
}: {
  service: AdminService;
}) => (
  <ServiceEnvironmentForm
    key={service.id}
    serviceId={service.id}
    api={environmentApi}
    variables={profileVariables(
      service.egg?.manifest,
      service.eggConfiguration?.profileId,
    )}
  />
);
