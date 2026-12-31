import { adaptMinecraftEgg } from '../minecraft-egg.adapter';

describe('Folia compiled installation identity', () => {
  const raw = () => ({
    schemaVersion: 2,
    metadata: {
      id: 'tyravex.minecraft.java.folia',
      name: 'Minecraft Java - Folia',
      version: '1.0.0',
      category: 'games',
    },
    source: { kind: 'none' },
    network: { ports: [{ protocol: 'tcp', containerPort: 25565 }] },
    lifecycle: {
      start: {
        executable: 'java',
        args: ['-jar', '/data/server.jar', 'nogui'],
      },
    },
    variables: [],
    provisioning: {
      kind: 'minecraft',
      engine: 'folia',
      versions: { channels: ['release'], allowlist: [] },
    },
  });
  it('adapts the Folia identity into the managed Minecraft path', () => {
    const egg = adaptMinecraftEgg(raw());
    expect(egg.catalog?.minecraft?.engine).toBe('folia');
    expect(egg.catalog?.install.mode).toBe('minecraft');
  });
  it('rejects a Folia recipe disguised as another engine', () => {
    const value = raw();
    value.metadata.id = 'tyravex.minecraft.java.fabric';
    expect(() => adaptMinecraftEgg(value)).toThrow(
      'Unsupported Minecraft engine identity',
    );
  });
});
