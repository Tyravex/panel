// Reads must not trap a confirmation dialog indefinitely. A timed-out mutation remains uncertain.
export const PLUGIN_READ_TIMEOUT = 30_000;
export const PLUGIN_MUTATION_TIMEOUT = 90_000;
