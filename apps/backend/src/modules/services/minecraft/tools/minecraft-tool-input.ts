import { BadRequestException } from '@nestjs/common';
import { MINECRAFT_TOOL_WRITES, type MinecraftToolInput } from '@shared/types';
export function minecraftToolInput(
  operation: string,
  input: unknown,
): asserts input is MinecraftToolInput {
  const fail = () => {
    throw new BadRequestException('MC_INVALID_REQUEST');
  };
  if (
    !(MINECRAFT_TOOL_WRITES as readonly string[]).includes(operation) ||
    !input ||
    typeof input !== 'object' ||
    Array.isArray(input)
  )
    fail();
  const args = input as Record<string, unknown>;
  if (
    operation !== 'minecraft.recovery.acknowledge' &&
    (typeof args.revision !== 'string' || !/^[a-f0-9]{64}$/.test(args.revision))
  )
    fail();
  const worldName = (value: unknown) =>
    typeof value === 'string' &&
    /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,63}$/u.test(value);
  if (
    operation.startsWith('minecraft.world.') &&
    operation !== 'minecraft.world.import' &&
    !worldName(args.name)
  )
    fail();
  if (
    ['minecraft.world.clone', 'minecraft.world.import'].includes(operation) &&
    !worldName(args.target)
  )
    fail();
  if (
    operation === 'minecraft.world.import' &&
    (typeof args.source !== 'string' ||
      !/^\/?imports\/[\p{L}\p{N}_ -]+(?:\/[\p{L}\p{N}_ -]+)*$/u.test(
        args.source,
      ))
  )
    fail();
  if (
    operation === 'minecraft.player.action' &&
    (typeof args.name !== 'string' ||
      !/^[A-Za-z0-9_]{1,16}$/.test(args.name) ||
      ![
        'whitelist-add',
        'whitelist-remove',
        'ban',
        'pardon',
        'kick',
        'op',
        'deop',
        'teleport',
        'gamemode',
        'heal',
        'feed',
        'give',
      ].includes(String(args.action)))
  )
    fail();
  if (
    Object.keys(args).some(
      (key) =>
        ![
          'revision',
          'values',
          'name',
          'target',
          'source',
          'seed',
          'action',
          'reason',
          'uuid',
          'contentBase64',
          'enabled',
          'confirmation',
          'extensionPlan',
        ].includes(key),
    )
  )
    fail();
  for (const key of [
    'revision',
    'name',
    'target',
    'source',
    'seed',
    'action',
    'reason',
    'uuid',
    'confirmation',
  ])
    if (
      args[key] !== undefined &&
      (typeof args[key] !== 'string' ||
        args[key].length > 512 ||
        /[\r\n\0]/.test(args[key]))
    )
      fail();
  if (operation === 'minecraft.player.action') {
    const values = (args.values ?? {}) as Record<string, unknown>;
    const action = String(args.action);
    const allowed =
      action === 'gamemode'
        ? ['mode']
        : action === 'give'
          ? ['item', 'count']
          : [];
    if (Object.keys(values).some((key) => !allowed.includes(key))) fail();
    if (
      action === 'teleport' &&
      (typeof args.target !== 'string' ||
        !/^[A-Za-z0-9_]{1,16}$/.test(args.target))
    )
      fail();
    if (
      action === 'gamemode' &&
      !['survival', 'creative', 'adventure', 'spectator'].includes(
        String(values.mode),
      )
    )
      fail();
    if (
      action === 'give' &&
      (typeof values.item !== 'string' ||
        !/^(?:minecraft:)?[a-z0-9_]{1,96}$/.test(values.item) ||
        typeof values.count !== 'string' ||
        !/^(?:[1-9]|[1-5][0-9]|6[0-4])$/.test(values.count))
    )
      fail();
  }
  if (operation === 'minecraft.world.create') {
    const values = (args.values ?? {}) as Record<string, unknown>;
    if (
      Object.keys(values).some(
        (key) => !['generator', 'template'].includes(key),
      )
    )
      fail();
    if (
      values.generator !== undefined &&
      (typeof values.generator !== 'string' ||
        !['default', 'flat', 'large_biomes', 'amplified'].includes(
          values.generator,
        ))
    )
      fail();
    if (
      values.template !== undefined &&
      (typeof values.template !== 'string' ||
        !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(values.template))
    )
      fail();
  }
  if (args.enabled !== undefined && typeof args.enabled !== 'boolean') fail();
  if (operation === 'minecraft.extensions.apply') {
    const plan = args.extensionPlan as Record<string, unknown> | undefined;
    if (
      !plan ||
      typeof plan !== 'object' ||
      Array.isArray(plan) ||
      typeof plan.engine !== 'string' ||
      typeof plan.gameVersion !== 'string' ||
      !Array.isArray(plan.files) ||
      (plan.files.length < 1 &&
        !(
          typeof plan.action === 'string' &&
          ['REMOVE', 'ENABLE', 'DISABLE'].includes(plan.action)
        )) ||
      plan.files.length > 256 ||
      !Array.isArray(plan.remove) ||
      plan.remove.length > 256
    )
      fail();
    if (
      plan!.action !== undefined &&
      (typeof plan!.action !== 'string' ||
        !['INSTALL', 'REMOVE', 'ENABLE', 'DISABLE'].includes(plan!.action))
    )
      fail();
    const action = plan!.action;
    if (
      typeof action === 'string' &&
      ['REMOVE', 'ENABLE', 'DISABLE'].includes(action)
    ) {
      if (
        (plan!.files as unknown[]).length !== 0 ||
        typeof plan!.target !== 'string' ||
        !/^(?:plugins|mods)\/[A-Za-z0-9][A-Za-z0-9._+-]{0,180}\.jar(?:\.disabled)?$/.test(
          plan!.target,
        )
      )
        fail();
      const removals = plan!.remove as unknown[];
      if (
        plan!.action === 'REMOVE'
          ? removals.length !== 1 || removals[0] !== plan!.target
          : removals.length !== 0
      )
        fail();
    } else if (plan!.target !== undefined) fail();
    const destination = (name: unknown) =>
      typeof name === 'string' &&
      name.length <= 240 &&
      !name.includes('\\') &&
      !name
        .split('/')
        .some(
          (part) =>
            !part || part === '.' || part === '..' || part.startsWith('.'),
        ) &&
      /^(?:plugins|mods|config|defaultconfigs|kubejs|scripts)\/[A-Za-z0-9_+./ -]+$/.test(
        name,
      );
    let inlineBytes = 0;
    for (const raw of plan!.files as unknown[]) {
      const file = raw as Record<string, unknown>;
      if (
        !file ||
        typeof file !== 'object' ||
        !['plugin', 'mod', 'config'].includes(String(file.kind)) ||
        typeof file.filename !== 'string' ||
        (file.enabled !== undefined && typeof file.enabled !== 'boolean') ||
        (file.kind !== 'config' &&
          !/^[A-Za-z0-9][A-Za-z0-9._+-]{0,180}\.jar$/.test(file.filename)) ||
        (file.destination !== undefined && !destination(file.destination)) ||
        typeof file.sha512 !== 'string' ||
        !/^[a-f0-9]{128}$/.test(file.sha512) ||
        !Number.isSafeInteger(file.size) ||
        Number(file.size) < 0 ||
        Number(file.size) > 256 * 1024 * 1024
      )
        fail();
      if (file.contentBase64 !== undefined) {
        if (
          typeof file.contentBase64 !== 'string' ||
          file.contentBase64.length > 2800000 ||
          !/^[A-Za-z0-9+/]*={0,2}$/.test(file.contentBase64)
        )
          fail();
        inlineBytes += Number(file.size);
      } else if (
        typeof file.url !== 'string' ||
        !file.url.startsWith('https://cdn.modrinth.com/data/')
      )
        fail();
    }
    if (
      inlineBytes > 2 * 1024 * 1024 ||
      (plan!.remove as unknown[]).some((value) => !destination(value))
    )
      fail();
  } else if (args.extensionPlan !== undefined) fail();
  if (
    args.values !== undefined &&
    (!args.values ||
      typeof args.values !== 'object' ||
      Array.isArray(args.values) ||
      Object.keys(args.values).length > 64 ||
      Object.entries(args.values).some(
        ([key, value]) =>
          key.length > 64 ||
          typeof value !== 'string' ||
          value.length > 4096 ||
          /[\r\0]/.test(value),
      ))
  )
    fail();
  if (
    args.contentBase64 !== undefined &&
    (typeof args.contentBase64 !== 'string' ||
      args.contentBase64.length > 7_000_000 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(args.contentBase64))
  )
    fail();
}
