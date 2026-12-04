import { isApplicationEnvironmentKey } from '@shared/types';
import type {
  EggManifest,
  ServiceEnvironmentDetails,
  ServiceEnvironmentVariable,
} from '@shared/types';
import { resolveEggVariables } from '@/modules/eggs/catalog/egg-catalog-options';

export function environmentMetadata(
  manifest: EggManifest | undefined,
  profileId: string | null | undefined,
  values: Record<string, string>,
): ServiceEnvironmentDetails {
  const variables: ServiceEnvironmentVariable[] = manifest
    ? resolveEggVariables(manifest, profileId).map(
        ({ name, required, secret }) => ({
          name,
          required,
          secret,
          origin: 'egg',
        }),
      )
    : [];
  for (const name of Object.keys(values)) {
    if (
      !variables.some((variable) => variable.name === name) &&
      isApplicationEnvironmentKey(name)
    ) {
      variables.push({ name, required: false, secret: true, origin: 'custom' });
    }
  }
  const stored = variables
    .filter(({ name }) => Object.prototype.hasOwnProperty.call(values, name))
    .map(({ name }) => name);
  const configured = stored.filter((name) => values[name].length > 0);
  const required = variables
    .filter((variable) => variable.required)
    .map(({ name }) => name);
  return {
    variables,
    stored,
    configured,
    required,
    missing: required.filter((name) => !configured.includes(name)),
  };
}
