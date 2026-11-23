/** An empty allowlist permits every official version in the selected channels. */
export interface MinecraftVersionPolicy {
  channels: MinecraftVersionChannel[];
  allowlist: string[];
}

export type MinecraftVersionChannel =
  | "release"
  | "snapshot"
  | "old_beta"
  | "old_alpha";

export interface MinecraftVersion {
  id: string;
  channel: MinecraftVersionChannel;
  releasedAt: string;
}

/** Immutable server artifact resolved by the panel from official Mojang metadata. */
export interface MinecraftServerArtifact {
  version: string;
  url: string;
  sha1: string;
  bytes: number;
  javaMajor: number;
}
