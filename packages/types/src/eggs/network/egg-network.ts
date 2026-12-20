import type { EggNetwork } from "./egg-network.types";

export const MINECRAFT_NETWORK: EggNetwork = {
  mode: "required",
  ports: [
    {
      name: "game",
      protocol: "tcp",
      containerPort: 25565,
      hostOffset: 0,
      purpose: "game",
    },
  ],
  dns: { mode: "srv", service: "minecraft" },
};
export const VALHEIM_NETWORK: EggNetwork = {
  mode: "required",
  ports: [
    {
      name: "game",
      protocol: "udp",
      containerPort: 2456,
      hostOffset: 0,
      purpose: "game",
    },
    {
      name: "valheim-query",
      protocol: "udp",
      containerPort: 2457,
      hostOffset: 1,
      purpose: "query",
    },
  ],
  dns: { mode: "address" },
};

/** Compatibility defaults for installed manifests; new manifests retain explicit requirements. */
export function resolveEggNetwork(
  egg?: {
    category?: string;
    network?: EggNetwork;
    catalog?: { install: { mode: string } };
  } | null,
): EggNetwork {
  if (!egg) return { mode: "none", ports: [], dns: { mode: "none" } };
  if (egg?.network) return egg.network;
  if (
    ["minecraft", "minecraft-proxy"].includes(egg?.catalog?.install.mode ?? "")
  )
    return MINECRAFT_NETWORK;
  if (egg?.catalog?.install.mode === "steamcmd") return VALHEIM_NETWORK;
  if (egg?.category === "server")
    return { mode: "required", ports: [], dns: { mode: "address" } };
  return {
    mode: "optional",
    ports: [
      {
        name: "http",
        protocol: "tcp",
        containerPort: egg?.catalog?.install.mode === "python" ? 8000 : 3000,
        hostOffset: 0,
        purpose: "http",
      },
    ],
    dns: { mode: "address" },
  };
}
