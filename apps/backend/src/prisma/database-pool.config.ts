export function positiveInteger(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const value = env[name];
  if (value === undefined) return fallback;
  const number = Number(value);
  if (
    !/^[0-9]+$/.test(value) ||
    !Number.isSafeInteger(number) ||
    number < minimum ||
    number > maximum
  )
    throw new Error(
      `${name} must be an integer between ${minimum} and ${maximum}`,
    );
  return number;
}

export function databasePoolConfig(env: NodeJS.ProcessEnv = process.env) {
  return {
    connectionString: env.DATABASE_URL,
    max: positiveInteger(env, 'DATABASE_POOL_MAX', 10, 1, 100),
    connectionTimeoutMillis: positiveInteger(
      env,
      'DATABASE_POOL_CONNECTION_TIMEOUT_MS',
      5000,
      100,
      60000,
    ),
    idleTimeoutMillis: positiveInteger(
      env,
      'DATABASE_POOL_IDLE_TIMEOUT_MS',
      30000,
      1000,
      600000,
    ),
  };
}
