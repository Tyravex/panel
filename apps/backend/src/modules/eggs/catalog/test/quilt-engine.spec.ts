import { adaptMinecraftEgg } from '../minecraft-egg.adapter';

describe('Quilt compiled installation identity', () => {
  const raw = () => ({
    schemaVersion: 2,
    metadata: {
      id: 'tyravex.minecraft.java.quilt',
      name: 'Minecraft Java - Quilt',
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
      engine: 'quilt',
      versions: { channels: ['release'], allowlist: [] },
    },
  });
  it('adapts the Quilt identity into the managed Minecraft path', () => {
    const egg = adaptMinecraftEgg(raw());
    expect(egg.catalog?.minecraft?.engine).toBe('quilt');
    expect(egg.catalog?.install.mode).toBe('minecraft');
  });
  it('rejects a Quilt recipe disguised as another engine', () => {
    const value = raw();
    value.metadata.id = 'tyravex.minecraft.java.fabric';
    expect(() => adaptMinecraftEgg(value)).toThrow(
      'Unsupported Minecraft engine identity',
    );
  });
});
