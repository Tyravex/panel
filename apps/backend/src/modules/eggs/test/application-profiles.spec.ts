import { adaptRepositoryEgg } from '../catalog/egg-repository.adapter';
import {
  buildInstallCatalog,
  resolveEggVariables,
} from '../catalog/egg-catalog-options';
import discord from './fixtures/catalog-v1/discord-nodejs.json';

const application = {
  description: 'An application profile',
  author: 'Example',
  version: 'main',
  repositoryUrl: 'https://github.com/example/bot.git',
  reference: 'main',
  subdirectory: 'bot',
};
const profile = {
  id: 'application',
  name: 'Application',
  startup: { mode: 'node-file', entrypoint: 'src/index.js' },
  runtimeVersion: '22',
  application,
  variables: [{ name: 'TOKEN', required: true, secret: true }],
};
const raw = () => ({ ...discord, profiles: [...discord.profiles, profile] });

describe('Application profiles', () => {
  it('preserves application source metadata and replaces generic variable declarations', () => {
    const manifest = adaptRepositoryEgg(raw());
    expect(manifest.catalog?.profiles.at(-1)?.application).toEqual(application);
    expect(resolveEggVariables(manifest, 'application')).toEqual(
      profile.variables,
    );
    expect(resolveEggVariables(manifest, 'discordjs')).toEqual(
      manifest.variables,
    );
  });
  it('treats an empty profile declaration as no variables and rejects stale profile IDs', () => {
    const manifest = adaptRepositoryEgg({
      ...discord,
      defaultProfile: 'application',
      profiles: [{ ...profile, variables: [] }],
    });
    expect(resolveEggVariables(manifest)).toEqual([]);
    expect(() => resolveEggVariables(manifest, 'missing')).toThrow(
      'Unknown Egg profile',
    );
  });
  it('selects a profile-specific pnpm installer without changing generic npm profiles', () => {
    const manifest = adaptRepositoryEgg({
      ...discord,
      profiles: [
        ...discord.profiles,
        { ...profile, install: { mode: 'nodejs', packageManager: 'pnpm' } },
      ],
    });
    expect(
      buildInstallCatalog(manifest, { profileId: 'application' })?.install,
    ).toEqual({ mode: 'nodejs', packageManager: 'pnpm' });
    expect(
      buildInstallCatalog(manifest, { profileId: 'discordjs' })?.install
        .packageManager,
    ).toBe('npm');
    expect(() =>
      adaptRepositoryEgg({
        ...discord,
        profiles: [
          { ...profile, install: { mode: 'python', packageManager: 'pip' } },
        ],
      }),
    ).toThrow();
  });
  it.each([
    'https://user:secret@github.com/example/bot',
    'http://github.com/example/bot',
    'https://github.com/example/bot?token=secret',
    'https://example.com/bot',
  ])('rejects unsafe application sources: %s', (repositoryUrl) => {
    expect(() =>
      adaptRepositoryEgg({
        ...discord,
        profiles: [
          { ...profile, application: { ...application, repositoryUrl } },
        ],
      }),
    ).toThrow();
  });
  it('rejects duplicate variables, traversal and executable profile fields', () => {
    expect(() =>
      adaptRepositoryEgg({
        ...discord,
        profiles: [
          {
            ...profile,
            variables: [...profile.variables, ...profile.variables],
          },
        ],
      }),
    ).toThrow();
    expect(() =>
      adaptRepositoryEgg({
        ...discord,
        profiles: [
          {
            ...profile,
            application: { ...application, subdirectory: '../escape' },
          },
        ],
      }),
    ).toThrow();
    expect(() =>
      adaptRepositoryEgg({
        ...discord,
        profiles: [
          {
            ...profile,
            application: { ...application, command: 'sh install.sh' },
          },
        ],
      }),
    ).toThrow();
  });
});
