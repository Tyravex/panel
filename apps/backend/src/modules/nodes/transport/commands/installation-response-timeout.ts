import { steamGameRecipe } from '@shared/types';
import type { AgentCommandPayload } from '../../protocol/agent-protocol';
import { INSTALL_RESPONSE_TIMEOUT_MS } from '../websocket/agent-websocket.constants';

/** Host recipes set the budget; untrusted payload fields cannot keep a command pending indefinitely. */
export function installationResponseTimeout(
  command: AgentCommandPayload,
): number {
  if (
    command.operation !== 'service.install' ||
    command.parameters.formatVersion !== 2
  )
    return INSTALL_RESPONSE_TIMEOUT_MS;
  const egg = command.parameters.egg;
  if (
    typeof egg === 'object' &&
    egg !== null &&
    'key' in egg &&
    typeof egg.key === 'string'
  ) {
    const recipe = steamGameRecipe(egg.key);
    if (recipe) return ((recipe.installTimeoutSeconds ?? 1800) + 360) * 1000;
  }
  const project = command.parameters.project;
  if (
    typeof project === 'object' &&
    project !== null &&
    'kind' in project &&
    (project.kind === 'hytale' ||
      (project.kind === 'steam' &&
        'appId' in project &&
        project.appId === 294420))
  )
    return 36 * 60_000;
  return INSTALL_RESPONSE_TIMEOUT_MS;
}
