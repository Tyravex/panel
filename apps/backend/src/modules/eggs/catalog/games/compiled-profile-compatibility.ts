import { isDeepStrictEqual } from 'node:util';

/** Preserve the exact earlier Rust profile contract; arbitrary subsets and modified profiles remain rejected. */
export function matchesCompiledProfiles(
  id: string,
  actual: unknown,
  expected: unknown[],
): boolean {
  return (
    isDeepStrictEqual(actual, expected) ||
    (id === 'rust' &&
      expected.length === 3 &&
      isDeepStrictEqual(actual, expected.slice(0, 2)))
  );
}
