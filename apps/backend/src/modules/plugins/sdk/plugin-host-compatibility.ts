import { ConflictException } from '@nestjs/common';
import {
  PLUGIN_API_VERSION,
  resolvePluginCompatibility,
  type PluginCompatibility,
} from '@shared/types';
import { PANEL_BUILD } from '@/modules/panel-updates/panel-build';

export function pluginHostCompatibility(declaration?: PluginCompatibility) {
  return resolvePluginCompatibility(declaration, {
    pluginApiVersion: PLUGIN_API_VERSION,
    panelVersion: PANEL_BUILD.version,
  });
}
export function assertPluginHostCompatibility(
  declaration?: PluginCompatibility,
) {
  const result = pluginHostCompatibility(declaration);
  if (!result.compatible)
    throw new ConflictException(`PLUGIN_COMPATIBILITY_${result.code}`);
}
