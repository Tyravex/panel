import { extensionManagementPlan } from '../extension-management-plan';
import type { MinecraftExtensionsView } from '@shared/types';

const snapshot: MinecraftExtensionsView = {
  revision: 'a'.repeat(64),
  installed: [],
  history: [],
  detectedEngine: 'paper',
  localFiles: [
    {
      path: 'plugins/manual.jar',
      filename: 'manual.jar',
      kind: 'plugin',
      size: 10,
      managed: false,
      enabled: true,
    },
  ],
};
describe('Local extension operation planning', () => {
  it.each([
    '../outside.jar',
    'server.jar',
    'plugins/a/other.jar',
    'config/settings.json',
    'plugins/manual.jar.disabled',
  ])('rejects missing or escaping target %s', (target) => {
    expect(() => extensionManagementPlan(snapshot, 'REMOVE', target)).toThrow();
  });
  it('does not accept an arbitrary action or a redundant enable', () => {
    expect(() =>
      extensionManagementPlan(snapshot, 'INSTALL', 'plugins/manual.jar'),
    ).toThrow('MC_INVALID_REQUEST');
    expect(() =>
      extensionManagementPlan(snapshot, 'ENABLE', 'plugins/manual.jar'),
    ).toThrow('MC_EXTENSION_UP_TO_DATE');
  });
  it('binds removal to exactly one inventory file', () => {
    expect(
      extensionManagementPlan(snapshot, 'REMOVE', 'plugins/manual.jar'),
    ).toEqual({
      action: 'REMOVE',
      target: 'plugins/manual.jar',
      files: [],
      remove: ['plugins/manual.jar'],
    });
    expect(() =>
      extensionManagementPlan(
        { ...snapshot, detectedEngine: 'fabric' },
        'REMOVE',
        'plugins/manual.jar',
      ),
    ).toThrow('MC_EXTENSION_ENGINE_MISMATCH');
  });
});
