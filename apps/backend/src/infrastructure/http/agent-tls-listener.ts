import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:https';
import type { RequestListener } from 'node:http';
import { isIP } from 'node:net';

export interface AgentTlsListener {
  server: Server;
  host: string;
  port: number;
}

/** Optional verified HTTPS listener; the existing browser HTTP endpoint stays available. */
export function createAgentTlsListener(
  handler: RequestListener,
  env: NodeJS.ProcessEnv = process.env,
): AgentTlsListener | null {
  const cert = env.AGENT_TLS_CERT_FILE;
  const key = env.AGENT_TLS_KEY_FILE;
  if (!cert && !key) return null;
  if (!cert || !key)
    throw new Error(
      'Configure both AGENT_TLS_CERT_FILE and AGENT_TLS_KEY_FILE',
    );
  const rawPort = env.AGENT_TLS_PORT ?? '8443';
  const port = Number(rawPort);
  const host = env.AGENT_TLS_HOST ?? '127.0.0.1';
  if (
    !/^\d+$/.test(rawPort) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !isIP(host)
  )
    throw new Error('Invalid Agent TLS listening address');
  return {
    server: createServer(
      {
        cert: readFileSync(cert),
        key: readFileSync(key),
        minVersion: 'TLSv1.2',
      },
      handler,
    ),
    host,
    port,
  };
}

export async function listenAgentTls(
  listener: AgentTlsListener,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    listener.server.once('error', reject);
    listener.server.listen(listener.port, listener.host, () => {
      listener.server.removeListener('error', reject);
      resolve();
    });
  });
}
