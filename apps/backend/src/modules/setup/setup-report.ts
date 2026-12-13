import type { SetupDeploymentInfo } from '@shared/types';

/** A deliberate allowlist: no environment URLs, credentials, paths or setup token. */
export function setupDeployment(
  env: NodeJS.ProcessEnv = process.env,
): SetupDeploymentInfo {
  const rawPort = env.TYRAVEX_HTTP_PORT ?? '8080';
  const port = /^\d{1,5}$/.test(rawPort) ? Number(rawPort) : 0;
  if (port < 1 || port > 65535) throw new Error('SETUP_DEPLOYMENT_INVALID');
  const installationMode = env.TYRAVEX_INSTALLATION_MODE ?? 'basic';
  const proxyMode = env.TYRAVEX_PROXY_MODE ?? 'automatic';
  if (
    !['basic', 'advanced'].includes(installationMode) ||
    !['automatic', 'external'].includes(proxyMode) ||
    (installationMode === 'basic' && proxyMode === 'external')
  )
    throw new Error('SETUP_DEPLOYMENT_INVALID');
  return {
    installationMode: installationMode as 'basic' | 'advanced',
    proxyMode: proxyMode as 'automatic' | 'external',
    proxyHttpPort: port,
  };
}
