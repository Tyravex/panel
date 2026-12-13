/** Compose must use the prepared private .env, never an ambient application's settings. */
function dockerEnvironment(environment = process.env) {
  return Object.fromEntries(Object.entries(environment).filter(([key]) => !/^(?:COMPOSE_|TYRAVEX_|PANEL_|POSTGRES_|JWT_)/.test(key) && !['DATABASE_URL', 'REDIS_URL', 'SERVICE_ENVIRONMENT_KEY', 'ARTWORK_DIRECTORY', 'CORS_ORIGIN', 'NODE_ENV', 'PORT'].includes(key)));
}
module.exports = { dockerEnvironment };
