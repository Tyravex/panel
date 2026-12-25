export const minecraftEggV2 = {
  schemaVersion: 2,
  metadata: {
    id: 'tyravex.minecraft.java.vanilla',
    name: 'Minecraft Vanilla',
    description: 'Official Vanilla server',
    version: '1.1.0',
    category: 'games',
  },
  runtime: {
    reference: `docker.io/library/eclipse-temurin@sha256:${'a'.repeat(64)}`,
    workingDirectory: '/app',
  },
  source: { kind: 'none' },
  network: {
    ports: [{ name: 'minecraft', protocol: 'tcp', containerPort: 25565 }],
  },
  storage: { mounts: [{ name: 'minecraft-data', containerPath: '/data' }] },
  lifecycle: {
    start: { executable: 'java', args: ['-jar', '/data/server.jar', 'nogui'] },
  },
  variables: [],
  provisioning: {
    kind: 'minecraft-vanilla',
    versions: { channels: ['release'], allowlist: [] },
  },
};
