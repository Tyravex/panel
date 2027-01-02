import { EggTagsService } from '../catalog/egg-tags.service';
import { PrismaService } from '@/prisma/prisma.service';
import {
  inferSystemEggTags,
  newerEggVersion,
  systemTagFilter,
  SYSTEM_EGG_TAGS,
} from '../catalog/egg-system-tags';
import type { EggManifest } from '@shared/types';

describe('Egg tags and privacy', () => {
  const db = {
    $queryRaw: jest.fn(),
    eggTag: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      update: jest.fn(),
    },
    egg: { findUnique: jest.fn() },
    eggTagAssignment: { deleteMany: jest.fn(), createMany: jest.fn() },
    adminAuditLog: { create: jest.fn() },
  };
  const prisma = {
    ...db,
    $transaction: (callback: (tx: typeof db) => unknown) => callback(db),
  };
  const tags = new EggTagsService(prisma as unknown as PrismaService);
  const user = { id: 42, permissions: [] };
  beforeEach(() => {
    jest.resetAllMocks();
    db.eggTag.count.mockResolvedValue(0);
    db.eggTag.create.mockResolvedValue({
      id: 'tag-1',
      name: 'My tag',
      color: 'blue',
      ownerId: 42,
    });
  });
  it('lets ordinary users create personal tags while rejecting shared scope', async () => {
    await tags.create(user, { name: 'My tag', color: 'blue' });
    expect(db.eggTag.create).toHaveBeenCalledWith({
      data: {
        name: 'My tag',
        slug: 'my tag',
        color: 'blue',
        ownerId: 42,
        scopeKey: 'user:42',
      },
    });
    await expect(
      tags.create(user, { name: 'Global', color: 'blue', shared: true }),
    ).rejects.toThrow();
  });
  it('does not allow deleting system or another userĂ˘â‚¬â„˘s private tags', async () => {
    await expect(tags.remove(user, 'system:discord-bot')).rejects.toThrow();
    db.eggTag.findUnique.mockResolvedValue({ id: 'tag-2', ownerId: 99 });
    await expect(
      tags.remove({ id: 42, permissions: ['egg:manage'] }, 'tag-2'),
    ).rejects.toThrow();
    expect(db.eggTag.delete).not.toHaveBeenCalled();
  });
  it('allows recoloring owned tags while keeping scope immutable', async () => {
    db.eggTag.findUnique.mockResolvedValue({ id: 'tag-1', ownerId: 42 });
    db.eggTag.update.mockResolvedValue({
      id: 'tag-1',
      ownerId: 42,
      name: 'Renamed',
      color: 'rose',
    });
    await tags.update(user, 'tag-1', { name: 'Renamed', color: 'rose' });
    expect(db.eggTag.update).toHaveBeenCalledWith({
      where: { id: 'tag-1' },
      data: { name: 'Renamed', slug: 'renamed', color: 'rose' },
    });
    await expect(
      tags.update(user, 'tag-1', {
        name: 'Renamed',
        color: 'rose',
        shared: false,
      }),
    ).rejects.toThrow();
    await expect(
      tags.update(user, 'system:nodejs', { name: 'Changed', color: 'rose' }),
    ).rejects.toThrow();
  });
  it('limits assignment to owned custom Eggs or administrators', async () => {
    db.egg.findUnique.mockResolvedValue({ sourceType: 'CUSTOM', ownerId: 99 });
    await expect(tags.assign(user, 'egg-1', [])).rejects.toThrow();
    db.egg.findUnique.mockResolvedValue({ sourceType: 'CUSTOM', ownerId: 42 });
    db.eggTag.findMany.mockResolvedValue([{ id: 'tag-1' }]);
    await tags.assign(user, 'egg-1', ['tag-1']);
    expect(db.eggTagAssignment.deleteMany).toHaveBeenCalledWith({
      where: {
        eggId: 'egg-1',
        tag: { OR: [{ ownerId: null }, { ownerId: 42 }] },
      },
    });
  });
  it('rejects arbitrary colors, duplicate tag assignments and missing private IDs', async () => {
    await expect(
      tags.create(user, { name: 'Tag', color: 'bg-[url(evil)]' }),
    ).rejects.toThrow();
    await expect(
      tags.assign(user, 'egg-1', ['tag-1', 'tag-1']),
    ).rejects.toThrow();
    db.egg.findUnique.mockResolvedValue({ sourceType: 'CUSTOM', ownerId: 42 });
    db.eggTag.findMany.mockResolvedValue([]);
    await expect(tags.assign(user, 'egg-1', ['private-tag'])).rejects.toThrow();
    expect(db.eggTagAssignment.deleteMany).not.toHaveBeenCalled();
  });
  it('infers stable colored system tags and compares versions numerically', () => {
    const manifest = {
      category: 'discord_bot',
      runtime: { image: 'node:22' },
    } as EggManifest;
    expect(
      inferSystemEggTags('bot', 'Bot', manifest).map((tag) => tag.id),
    ).toEqual(['system:discord-bot', 'system:nodejs']);
    expect(newerEggVersion('1.10.0', '1.9.0')).toBe(true);
    expect(newerEggVersion('1.2.0', '1.10.0')).toBe(false);
    expect(newerEggVersion('latest', '1.0.0')).toBe(false);
  });
  it('automatically assigns Valheim, SteamCMD and Vanilla with the agreed colors', () => {
    const manifest = {
      category: 'server',
      catalog: { install: { mode: 'steamcmd' } },
    } as EggManifest;
    expect(
      inferSystemEggTags('tyravex.valheim.vanilla', 'Valheim', manifest),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'system:valheim', color: 'slate' }),
        expect.objectContaining({ id: 'system:steamcmd', color: 'amber' }),
        expect.objectContaining({ id: 'system:vanilla', color: 'green' }),
      ]),
    );
  });
  it('marks Minecraft Vanilla without guessing the variant from a display name', () => {
    const manifest = { category: 'server' } as EggManifest;
    expect(
      inferSystemEggTags(
        'tyravex.minecraft.java.vanilla',
        'Minecraft',
        manifest,
      ).map((tag) => tag.id),
    ).toContain('system:vanilla');
    expect(
      inferSystemEggTags(
        'custom-modded',
        'Valheim Vanilla compatible',
        manifest,
      ).map((tag) => tag.id),
    ).not.toContain('system:vanilla');
    expect(
      inferSystemEggTags(
        'custom-modded',
        'Valheim Vanilla compatible',
        manifest,
      ).map((tag) => tag.id),
    ).not.toContain('system:valheim');
  });
  it('uses the SteamCMD installer tag for other future games without calling them Vanilla', () => {
    const manifest = {
      category: 'server',
      catalog: { install: { mode: 'steamcmd' } },
    } as EggManifest;
    const ids = inferSystemEggTags('custom.game', 'Other game', manifest).map(
      (tag) => tag.id,
    );
    expect(ids).toContain('system:steamcmd');
    expect(ids).not.toContain('system:vanilla');
  });
  it('supports the same identity and installer rules in the catalog filters', () => {
    expect(systemTagFilter('system:valheim')).toEqual({
      key: 'tyravex.valheim.vanilla',
    });
    expect(systemTagFilter('system:vanilla')).toEqual({
      key: {
        in: [
          'tyravex.minecraft.java.vanilla',
          'tyravex.valheim.vanilla',
          'tyravex.hytale.vanilla',
          'tyravex.sevendaystodie.vanilla',
          'tyravex.americasarmy.provinggrounds',
          'tyravex.justcause3.multiplayer',
          'tyravex.nuclearoption.vanilla',
          'tyravex.longvinter.vanilla',
          'tyravex.mordhau.vanilla',
          'tyravex.renown.vanilla',
          'tyravex.humanitz.vanilla',
          'tyravex.plainsofpain.vanilla',
          'tyravex.risingworld.unity.vanilla',
          'tyravex.holdfast.vanilla',
          'tyravex.satisfactory.vanilla',
          'tyravex.eco.vanilla',
          'tyravex.rust.vanilla',
          'tyravex.necesse.vanilla',
          'tyravex.nmrih.vanilla',
          'tyravex.quakelive.vanilla',
          'tyravex.garrysmod.vanilla',
          'tyravex.left4dead2.vanilla',
          'tyravex.left4dead.vanilla',
          'tyravex.projectzomboid.vanilla',
          'tyravex.puck.vanilla',
          'tyravex.insurgency.sandstorm',
          'tyravex.operationharshdoorstop.vanilla',
          'tyravex.halflife2.deathmatch',
          'tyravex.archean.vanilla',
          'tyravex.dontstarvetogether.vanilla',
          'tyravex.citadel.vanilla',
          'tyravex.fistfuloffrags.vanilla',
          'tyravex.armareforger.vanilla',
          'tyravex.counterstrike.source',
          'tyravex.counterstrike16.vanilla',
          'tyravex.palworld.vanilla',
          'tyravex.barotrauma.vanilla',
          'tyravex.avorion.vanilla',
          'tyravex.colonysurvival.vanilla',
          'tyravex.assaultcube.vanilla',
          'tyravex.sauerbraten.vanilla',
          'tyravex.clonehero.vanilla',
          'tyravex.powernukkitx.vanilla',
          'tyravex.openra.vanilla',
          'tyravex.openrct2.vanilla',
          'tyravex.classicube.mcgalaxy',
          'tyravex.lac.online',
          'tyravex.neverwinter.nights.enhanced',
          'tyravex.rimworld.together',
          'tyravex.multitheftauto.vanilla',
          'tyravex.ddnet.vanilla',
          'tyravex.factorio.vanilla',
          'tyravex.clusterio.standalone',
          'tyravex.kerbal.darkmultiplayer',
          'tyravex.assetto.server',
          'tyravex.nzp.server',
          'tyravex.soldat.server',
          'tyravex.srb2.server',
          'tyravex.kissmp.vanilla',
          'tyravex.cuberite.vanilla',
          'tyravex.beammp.vanilla',
          'tyravex.cs2d.vanilla',
          'tyravex.gtac.vanilla',
          'tyravex.mindustry.vanilla',
          'tyravex.limbo.vanilla',
          'tyravex.nanolimbo.vanilla',
          'tyravex.impostor.vanilla',
          'tyravex.openmp.vanilla',
          'tyravex.luanti.minetest',
        ],
      },
    });
    expect(systemTagFilter('system:steamcmd')).toEqual({
      manifest: { path: ['catalog', 'install', 'mode'], equals: 'steamcmd' },
    });
  });
  it('offers the rose Modded tag without mislabeling current Vanilla recipes or unknown names', () => {
    expect(SYSTEM_EGG_TAGS).toContainEqual(
      expect.objectContaining({
        id: 'system:modded',
        name: 'Modded',
        color: 'rose',
        system: true,
      }),
    );
    expect(systemTagFilter('system:modded')).toEqual({
      key: {
        in: [
          'tyravex.minecraft.java.fabric',
          'tyravex.minecraft.java.quilt',
          'tyravex.minecraft.java.forge',
          'tyravex.minecraft.java.neoforge',
        ],
      },
    });
    for (const engine of ['fabric', 'quilt', 'forge', 'neoforge'])
      expect(
        inferSystemEggTags(`tyravex.minecraft.java.${engine}`, engine, {
          category: 'server',
        } as EggManifest).map((tag) => tag.id),
      ).toContain('system:modded');
    for (const key of [
      'tyravex.minecraft.java.vanilla',
      'tyravex.valheim.vanilla',
      'custom.modded',
    ]) {
      expect(
        inferSystemEggTags(key, 'Modded server', {
          category: 'server',
        } as EggManifest).map((tag) => tag.id),
      ).not.toContain('system:modded');
    }
  });
});
