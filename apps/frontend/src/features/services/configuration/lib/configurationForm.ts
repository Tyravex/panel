import type { ProjectSourceType } from '../../files/ProjectSourcePicker';
import type { OwnerConfigurationInput, OwnerServiceConfiguration } from '../api/serviceConfigurationApi';

export interface ConfigurationFields { sourceType: ProjectSourceType; eggId: string; projectRepositoryUrl: string; projectRef: string; projectSubdirectory: string; profileId: string; runtimeVersion: string }
export const configurationFields = (configuration: OwnerServiceConfiguration): ConfigurationFields => ({
  sourceType: configuration.eggConfiguration?.sourceType ?? (configuration.eggConfiguration?.projectRepositoryUrl ? 'GIT' : 'FILES'),
  eggId: configuration.egg?.id ?? '',
  projectRepositoryUrl: configuration.eggConfiguration?.projectRepositoryUrl ?? '', projectRef: configuration.eggConfiguration?.projectRef ?? '',
  projectSubdirectory: configuration.eggConfiguration?.projectSubdirectory ?? '.', profileId: configuration.eggConfiguration?.profileId ?? '', runtimeVersion: configuration.eggConfiguration?.runtimeVersion ?? '',
});
export function configurationInput(fields: ConfigurationFields, baseline: ConfigurationFields, revision: string): OwnerConfigurationInput {
  const payload: OwnerConfigurationInput = { expectedUpdatedAt: revision };
  const eggChanged = fields.eggId !== baseline.eggId;
  if (fields.sourceType !== baseline.sourceType || (fields.sourceType === 'APPLICATION' && (eggChanged || fields.profileId !== baseline.profileId))) payload.sourceType = fields.sourceType;
  if (eggChanged) payload.eggId = fields.eggId;
  if (fields.profileId !== baseline.profileId) payload.profileId = fields.profileId;
  if (fields.runtimeVersion !== baseline.runtimeVersion) payload.runtimeVersion = fields.runtimeVersion;
  if (fields.sourceType === 'FILES' || fields.sourceType === 'APPLICATION') return payload;
  if (fields.projectRepositoryUrl !== baseline.projectRepositoryUrl || fields.projectRef !== baseline.projectRef || fields.projectSubdirectory !== baseline.projectSubdirectory) {
    if (!fields.projectRepositoryUrl.trim()) {
      if (eggChanged) return payload;
      throw new Error('PUBLIC_GIT_PROJECT_REQUIRED');
    }
    payload.projectRepositoryUrl = fields.projectRepositoryUrl.trim(); payload.projectRef = fields.projectRef.trim(); payload.projectSubdirectory = fields.projectSubdirectory.trim() || '.';
  }
  return payload;
}
