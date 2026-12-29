import type { EggNetwork } from "../../eggs/network/egg-network.types";

/** The agent owns these fixed recipes; a catalog must not provide arbitrary shell commands. */
export const HYTALE_EGG_KEY = "tyravex.hytale.vanilla";
export const SEVEN_DAYS_EGG_KEY = "tyravex.sevendaystodie.vanilla";
export const HYTALE_RUNTIME_IMAGE =
  "docker.io/library/eclipse-temurin@sha256:24dd15ea22d69a0e802f9ed1dea120a2778de842c327586c9395e47d57a8f788";
export const HYTALE_AUTH_VARIABLES = [
  "HYTALE_DOWNLOAD_CREDENTIALS",
  "HYTALE_SERVER_SESSION_TOKEN",
  "HYTALE_SERVER_IDENTITY_TOKEN",
] as const;
export const HYTALE_NETWORK: EggNetwork = {
  mode: "required",
  ports: [
    {
      name: "game",
      protocol: "udp",
      containerPort: 5520,
      hostOffset: 0,
      purpose: "game",
    },
  ],
  dns: { mode: "srv", service: "hytale" },
};
export const SEVEN_DAYS_NETWORK: EggNetwork = {
  mode: "required",
  ports: [
    {
      name: "game",
      protocol: "tcp",
      containerPort: 26900,
      hostOffset: 0,
      purpose: "game",
    },
    {
      name: "game-udp",
      protocol: "udp",
      containerPort: 26900,
      hostOffset: 0,
      purpose: "game",
    },
    {
      name: "game-udp-1",
      protocol: "udp",
      containerPort: 26901,
      hostOffset: 1,
      purpose: "game",
    },
    {
      name: "game-udp-2",
      protocol: "udp",
      containerPort: 26902,
      hostOffset: 2,
      purpose: "game",
    },
    {
      name: "game-udp-3",
      protocol: "udp",
      containerPort: 26903,
      hostOffset: 3,
      purpose: "query",
    },
  ],
  dns: { mode: "address" },
};
