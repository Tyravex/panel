import { createHash } from 'node:crypto';

export interface BotIdentity {
  name: string;
  platform: 'discord' | 'telegram';
  avatar?: Buffer;
  mime?: string;
  version?: string;
}
type Json = Record<string, unknown>;
function record(value: unknown): value is Json {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
async function remote(url: string, authorization?: string) {
  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
    headers: authorization ? { Authorization: authorization } : undefined,
  });
  if (
    !response.ok ||
    Number(response.headers.get('content-length') ?? 0) > 2 * 1024 * 1024 ||
    !response.body
  )
    throw new Error('IDENTITY_UNAVAILABLE');
  const reader = response.body.getReader(),
    chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      total += result.value.length;
      if (total > 2 * 1024 * 1024) throw new Error('IDENTITY_TOO_LARGE');
      chunks.push(result.value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return {
    bytes: Buffer.concat(chunks),
    mime: response.headers.get('content-type')?.split(';')[0] ?? '',
  };
}
async function json(url: string, authorization?: string): Promise<Json> {
  const value: unknown = JSON.parse(
    (await remote(url, authorization)).bytes.toString('utf8'),
  );
  if (!record(value)) throw new Error('IDENTITY_UNAVAILABLE');
  return value;
}
export async function fetchBotIdentity(
  platform: 'discord' | 'telegram',
  token: string,
): Promise<BotIdentity> {
  let identity: BotIdentity;
  if (platform === 'discord') {
    const user = await json(
      'https://discord.com/api/v10/users/@me',
      `Bot ${token}`,
    );
    if (
      user.bot !== true ||
      typeof user.id !== 'string' ||
      !/^\d{1,24}$/.test(user.id) ||
      typeof user.username !== 'string'
    )
      throw new Error('INVALID_BOT');
    identity = { platform, name: user.username.slice(0, 100) };
    if (
      typeof user.avatar === 'string' &&
      /^(?:a_)?[a-f0-9]{32}$/.test(user.avatar)
    ) {
      const image = await remote(
        `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`,
      );
      if (
        ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(
          image.mime,
        )
      ) {
        identity.avatar = image.bytes;
        identity.mime = image.mime;
      }
    }
  } else {
    if (!/^\d{1,24}:[A-Za-z0-9_-]{20,128}$/.test(token))
      throw new Error('INVALID_BOT');
    const base = `https://api.telegram.org/bot${token}`,
      user = await json(`${base}/getMe`);
    if (
      user.ok !== true ||
      !record(user.result) ||
      user.result.is_bot !== true ||
      !Number.isSafeInteger(user.result.id)
    )
      throw new Error('INVALID_BOT');
    identity = {
      platform,
      name: (typeof user.result.username === 'string'
        ? user.result.username
        : typeof user.result.first_name === 'string'
          ? user.result.first_name
          : ''
      ).slice(0, 100),
    };
    const photos = await json(
      `${base}/getUserProfilePhotos?user_id=${String(user.result.id)}&limit=1`,
    );
    const groups =
      record(photos.result) && Array.isArray(photos.result.photos)
        ? photos.result.photos
        : [];
    const first: unknown = Array.isArray(groups[0]) ? groups[0][0] : null;
    if (record(first) && typeof first.file_id === 'string') {
      const file = await json(
          `${base}/getFile?file_id=${encodeURIComponent(first.file_id)}`,
        ),
        result = record(file.result) ? file.result : {};
      if (
        file.ok === true &&
        typeof result.file_path === 'string' &&
        /^[A-Za-z0-9_/-]+\.(?:jpg|jpeg|png|webp)$/.test(result.file_path) &&
        !result.file_path.split('/').includes('..')
      ) {
        const image = await remote(
          `https://api.telegram.org/file/bot${token}/${result.file_path}`,
        );
        if (['image/png', 'image/jpeg', 'image/webp'].includes(image.mime)) {
          identity.avatar = image.bytes;
          identity.mime = image.mime;
        }
      }
    }
  }
  if (identity.avatar)
    identity.version = createHash('sha256')
      .update(identity.avatar)
      .digest('hex')
      .slice(0, 16);
  return identity;
}
