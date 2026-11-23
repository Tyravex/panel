import { expect, it } from 'vitest';
import { resolveWorkspaceProfile } from '../workspaceProfiles';

it.each([
  ['discord_bot', null, 'discord'], ['telegram_bot', null, 'telegram'],
  ['minecraft', null, 'minecraft'], ['game_server', 'tyravex.minecraft.paper', 'minecraft'],
  ['game_server', 'tyravex.rust', 'game'], ['custom', null, 'other'],
])('resolves category %s and Egg %s to profile %s', (category, egg, expected) => {
  expect(resolveWorkspaceProfile(category, egg).id).toBe(expected);
});
