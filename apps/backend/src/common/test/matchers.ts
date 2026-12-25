// Jest types its asymmetric matchers as any. Keep them opaque in typed fixtures.
export const testMatch = {
  any: (constructor: unknown) =>
    expect.any(constructor) as jest.AsymmetricMatcher,
  anything: () => expect.anything() as jest.AsymmetricMatcher,
  objectContaining: <Sample = Record<string, unknown>>(sample: Sample) =>
    expect.objectContaining(sample) as jest.AsymmetricMatcher,
  arrayContaining: (sample: unknown[]) =>
    expect.arrayContaining(sample) as jest.AsymmetricMatcher,
  stringContaining: (sample: string) =>
    expect.stringContaining(sample) as jest.AsymmetricMatcher,
  stringMatching: (sample: string | RegExp) =>
    expect.stringMatching(sample) as jest.AsymmetricMatcher,
};
