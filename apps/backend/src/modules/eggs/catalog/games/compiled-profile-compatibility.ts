import { isDeepStrictEqual } from 'node:util';

/** Preserve exact earlier releases only: Rust's original pair and CS 1.6's no-profile Vanilla manifest. */
export function matchesCompiledProfiles(
  id: string,
  actual: unknown,
  expected: unknown[],
): boolean {
  return (
    isDeepStrictEqual(actual, expected) ||
    (id === 'rust' &&
      expected.length === 3 &&
      isDeepStrictEqual(actual, expected.slice(0, 2))) ||
    (id === 'counter-strike-1-6-vanilla' &&
      expected.length === 2 &&
      isDeepStrictEqual(actual, []))
  );
}
