import {
  MINECRAFT_NETWORK,
  resolveEggNetwork,
  type EggManifest,
  type EggNetwork,
} from '@shared/types';

export function domainNetwork(service: {
  egg?: { manifest: unknown } | null;
  minecraftConfiguration?: unknown;
}): EggNetwork {
  if (service.egg)
    return resolveEggNetwork(service.egg.manifest as EggManifest);
  // Previously imported services remain readable while they acquire explicit metadata.
  return service.minecraftConfiguration
    ? MINECRAFT_NETWORK
    : { mode: 'required', ports: [], dns: { mode: 'address' } };
}

export function zoneAllowsEgg(
  zone: { allowedEggKeys?: string[] },
  key?: string | null,
) {
  return (
    !zone.allowedEggKeys?.length || (!!key && zone.allowedEggKeys.includes(key))
  );
}
