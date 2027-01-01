import { adaptMinecraftEgg } from '../minecraft-egg.adapter';

describe('CanvasMC compiled installation identity', () => {
  const raw = () => ({
    schemaVersion: 2,
    metadata: {
      id: 'tyravex.minecraft.java.canvas',
      name: 'Minecraft Java - CanvasMC',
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
      engine: 'canvas',
      versions: { channels: ['release'], allowlist: [] },
    },
  });
  it('adapts the CanvasMC identity into the managed Minecraft path', () => {
    const egg = adaptMinecraftEgg(raw());
    expect(egg.catalog?.minecraft?.engine).toBe('canvas');
    expect(egg.catalog?.install.mode).toBe('minecraft');
    expect(egg.resources.memoryMb).toBe(4096);
    expect(egg.catalog?.defaultVersion).toBe('25');
  });
  it('rejects a CanvasMC recipe disguised as another engine', () => {
    const value = raw();
    value.metadata.id = 'tyravex.minecraft.java.fabric';
    expect(() => adaptMinecraftEgg(value)).toThrow(
      'Unsupported Minecraft engine identity',
    );
  });
});
