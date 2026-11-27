import { expect, it } from "vitest";
import { isSensitiveFile } from "../lib/sensitiveFile";

it.each([
  ".env",
  "/bot/.env.production",
  "D:\\project\\.ENV.local",
  "/root/.aws/credentials",
  "/root/.ssh/config",
  "/ssh/id_ed25519",
  "id_ecdsa_sk",
  "private.pem",
  "tls.KEY",
  "keystore.p12",
  "server.properties",
  "credentials.json",
  "secrets.production.yaml",
  "service-account.json",
  ".npmrc",
  ".pgpass",
])("recognizes credential file %s", (path) =>
  expect(isSensitiveFile(path)).toBe(true),
);

it.each([
  "README.md",
  "/app/package.json",
  "/src/main.ts",
  "/ssh/id_ed25519.pub",
  "environment.ts",
  "/.env/docs.md",
])("leaves ordinary file %s available", (path) =>
  expect(isSensitiveFile(path)).toBe(false),
);
