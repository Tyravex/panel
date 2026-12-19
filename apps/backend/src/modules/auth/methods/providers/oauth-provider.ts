import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type * as OAuth from 'oauth4webapi';
import * as oauth from 'oauth4webapi';
import type { PrismaService } from '@/prisma/prisma.service';
import type {
  AuthenticationProvider,
  ExternalIdentityProof,
} from '@/modules/plugins/sdk/backend-plugin';
import {
  decryptSecuritySecret,
  encryptSecuritySecret,
  securityKey,
} from '@/infrastructure/security/secret-vault';
import { methodCallback } from '../method-policy';
interface ProviderRow {
  enabled: boolean;
  client_id: string;
  encrypted_secret: string;
  revision: number;
}
export interface OAuthProviderDefinition {
  id: string;
  name: string;
  schema: string;
  server: OAuth.AuthorizationServer;
  scopes: string;
  oidc: boolean;
  identity?: (accessToken: string) => Promise<ExternalIdentityProof>;
}
/** Fixed reviewed metadata belongs to the provider plugin; this adapter owns common protocol handling. */
export function createOAuthProvider(
  prisma: PrismaService,
  definition: OAuthProviderDefinition,
): AuthenticationProvider {
  if (!/^plugin_[a-z0-9_]+$/.test(definition.schema))
    throw new Error('INVALID_PROVIDER_SCHEMA');
  const table = Prisma.raw(`"${definition.schema}"."configuration"`);
  const purpose = `oauth-client:${definition.id}`;
  const read = async (tx: Prisma.TransactionClient = prisma) => {
    const rows = await tx.$queryRaw<ProviderRow[]>(
      Prisma.sql`SELECT enabled,client_id,encrypted_secret,revision FROM ${table} WHERE id=1`,
    );
    return (
      rows[0] ?? {
        enabled: false,
        client_id: '',
        encrypted_secret: '',
        revision: 0,
      }
    );
  };
  const ready = () => {
    try {
      securityKey();
      return true;
    } catch {
      return false;
    }
  };
  const credentials = async () => {
    const row = await read();
    if (!row.enabled || !row.client_id || !row.encrypted_secret || !ready())
      throw new ServiceUnavailableException('LOGIN_PROVIDER_UNAVAILABLE');
    return {
      client: { client_id: row.client_id },
      auth: oauth.ClientSecretPost(
        decryptSecuritySecret(row.encrypted_secret, purpose),
      ),
    };
  };
  return {
    name: definition.name,
    async configuration(tx) {
      const row = await read(tx);
      let redirectUri: string | null = null;
      try {
        redirectUri = methodCallback(definition.id);
      } catch {
        /* Missing deployment configuration is visible, not guessed from a request Host header. */
      }
      return {
        enabled: row.enabled,
        clientId: row.client_id,
        hasSecret: !!row.encrypted_secret,
        keyReady: ready(),
        revision: row.revision,
        redirectUri,
      };
    },
    async configure(input, actorId) {
      if (
        typeof input.enabled !== 'boolean' ||
        typeof input.clientId !== 'string' ||
        input.clientId.length > 255 ||
        /\s/.test(input.clientId) ||
        !Number.isSafeInteger(input.revision) ||
        input.revision < 0 ||
        (input.clientSecret !== undefined &&
          (typeof input.clientSecret !== 'string' ||
            input.clientSecret.length > 4096))
      )
        throw new BadRequestException('LOGIN_PROVIDER_INPUT_INVALID');
      await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${definition.id + '.lifecycle'}))::text`;
        const plugin = await tx.plugin.findUnique({
          where: { id: definition.id },
          select: { status: true },
        });
        if (plugin?.status !== 'INSTALLED')
          throw new ServiceUnavailableException('LOGIN_PROVIDER_UNAVAILABLE');
        const rows = await tx.$queryRaw<ProviderRow[]>(
          Prisma.sql`SELECT enabled,client_id,encrypted_secret,revision FROM ${table} WHERE id=1 FOR UPDATE`,
        );
        const row = rows[0];
        if (!row || row.revision !== input.revision)
          throw new ConflictException('LOGIN_METHOD_CONFLICT');
        // Never silently associate an old secret with a different OAuth client.
        if (
          row.client_id &&
          row.client_id !== input.clientId.trim() &&
          !input.clientSecret
        )
          throw new BadRequestException('LOGIN_PROVIDER_SECRET_REQUIRED');
        const secret = input.clientSecret
          ? encryptSecuritySecret(input.clientSecret, purpose)
          : row.encrypted_secret;
        if (input.enabled && (!input.clientId.trim() || !secret || !ready()))
          throw new BadRequestException(
            'LOGIN_PROVIDER_CONFIGURATION_REQUIRED',
          );
        await tx.$executeRaw(
          Prisma.sql`UPDATE ${table} SET enabled=${input.enabled},client_id=${input.clientId.trim()},encrypted_secret=${secret},revision=revision+1 WHERE id=1`,
        );
        await tx.adminAuditLog.create({
          data: {
            actorId,
            action: 'LOGIN_PROVIDER_UPDATED',
            targetType: 'PLUGIN',
            targetId: definition.id,
            metadata: { enabled: input.enabled },
          },
        });
      });
    },
    async authorize(input) {
      const { client } = await credentials();
      const url = new URL(definition.server.authorization_endpoint!);
      url.search = new URLSearchParams({
        client_id: client.client_id,
        response_type: 'code',
        redirect_uri: input.redirectUri,
        scope: definition.scopes,
        state: input.state,
        code_challenge: await oauth.calculatePKCECodeChallenge(input.verifier),
        code_challenge_method: 'S256',
        ...(definition.oidc ? { nonce: input.nonce } : {}),
      }).toString();
      return url.href;
    },
    async verify(input) {
      try {
        const { client, auth } = await credentials();
        const params = oauth.validateAuthResponse(
          definition.server,
          client,
          new URLSearchParams({
            code: input.code,
            state: input.state,
            ...(input.issuer ? { iss: input.issuer } : {}),
          }),
          input.state,
        );
        const options = {
          [oauth.customFetch]: boundedOAuthFetch,
          signal: AbortSignal.timeout(8000),
        };
        const response = await oauth.authorizationCodeGrantRequest(
          definition.server,
          client,
          auth,
          params,
          input.redirectUri,
          input.verifier,
          options,
        );
        const result = await oauth.processAuthorizationCodeResponse(
          definition.server,
          client,
          response,
          definition.oidc
            ? { expectedNonce: input.nonce, requireIdToken: true }
            : undefined,
        );
        if (definition.oidc) {
          await oauth.validateApplicationLevelSignature(
            definition.server,
            response,
            options,
          );
          const claims = oauth.getValidatedIdTokenClaims(result);
          if (
            !claims ||
            typeof claims.sub !== 'string' ||
            !claims.sub ||
            claims.sub.length > 255 ||
            claims.email_verified !== true ||
            typeof claims.email !== 'string'
          )
            throw new Error('UNVERIFIED_IDENTITY');
          return { subject: claims.sub, label: claims.email.slice(0, 120) };
        }
        if (!definition.identity) throw new Error('IDENTITY_ADAPTER_REQUIRED');
        return await definition.identity(result.access_token);
      } catch {
        throw new UnauthorizedException('LOGIN_PROVIDER_VERIFICATION_FAILED');
      }
    },
  };
}
/** Trusted endpoints only; reject redirects and cap the bytes read before library JSON parsing. */
export const boundedOAuthFetch: typeof fetch = async (input, init) => {
  const url = new URL(
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : input.url,
  );
  if (
    url.protocol !== 'https:' ||
    ![
      'discord.com',
      'accounts.google.com',
      'oauth2.googleapis.com',
      'www.googleapis.com',
      'openidconnect.googleapis.com',
    ].includes(url.hostname) ||
    url.username ||
    url.password
  )
    throw new Error('OAUTH_ENDPOINT_REJECTED');
  const response = await fetch(input, {
    ...init,
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  const reader = response.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (reader)
    try {
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.length;
        if (size > 131072) throw new Error('OAUTH_RESPONSE_TOO_LARGE');
        chunks.push(part.value);
      }
    } finally {
      await reader.cancel();
    }
  return new Response(Buffer.concat(chunks), {
    status: response.status,
    headers: response.headers,
  });
};
