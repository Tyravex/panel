import { api } from "@/shared/api/client";
import type {
  AddServiceDomain,
  DomainAdministrationView,
  DomainSettingsInput,
  DomainZoneInput,
  NodeDomainEndpointInput,
  ServiceDomainsView,
} from "@shared/types";

export const domainsApi = {
  replace: (
    id: string,
    admin: boolean,
    domainId: string,
    input: AddServiceDomain,
  ) =>
    api.post(
      `${admin ? "/admin" : ""}/services/${id}/domains/${domainId}/replace`,
      input,
    ),
  service: async (id: string, admin: boolean, signal?: AbortSignal) =>
    (
      await api.get<ServiceDomainsView>(
        `${admin ? "/admin" : ""}/services/${id}/domains`,
        { signal },
      )
    ).data,
  add: (id: string, admin: boolean, input: AddServiceDomain) =>
    api.post(`${admin ? "/admin" : ""}/services/${id}/domains`, input),
  edit: (
    id: string,
    admin: boolean,
    domainId: string,
    input: { alias?: string; isPrimary?: true },
  ) =>
    api.patch(
      `${admin ? "/admin" : ""}/services/${id}/domains/${domainId}`,
      input,
    ),
  remove: (id: string, admin: boolean, domainId: string) =>
    api.delete(`${admin ? "/admin" : ""}/services/${id}/domains/${domainId}`),
  check: (id: string, admin: boolean, domainId: string) =>
    api.post(
      `${admin ? "/admin" : ""}/services/${id}/domains/${domainId}/check`,
    ),
  administration: async (signal?: AbortSignal) =>
    (await api.get<DomainAdministrationView>("/admin/domains", { signal }))
      .data,
  settings: (input: DomainSettingsInput) =>
    api.patch("/admin/domains/settings", input),
  zone: (input: DomainZoneInput, id?: string) =>
    id
      ? api.patch(`/admin/domains/zones/${id}`, input)
      : api.post("/admin/domains/zones", input),
  endpoint: (id: string, input: NodeDomainEndpointInput) =>
    api.patch(`/admin/domains/nodes/${id}/endpoint`, input),
};
