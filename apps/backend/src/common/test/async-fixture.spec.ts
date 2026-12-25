import { asyncFixture } from './async-fixture';

it('keeps immediate side effects and exposes the result as a promise', async () => {
  const seen: string[] = [];
  const operation = asyncFixture((name: string) => {
    seen.push(name);
    return 7;
  });
  const result = operation('locked');
  expect(seen).toEqual(['locked']);
  await expect(result).resolves.toBe(7);
});

it('turns synchronous exceptions into rejected promises', async () => {
  const failure = new Error('fixture failed');
  const operation = asyncFixture(() => {
    throw failure;
  });
  let result!: Promise<never>;
  expect(() => {
    result = operation();
  }).not.toThrow();
  await expect(result).rejects.toBe(failure);
});

it('adopts an existing promise without wrapping its value', async () => {
  const operation = asyncFixture(() => Promise.resolve(7));
  await expect(operation()).resolves.toBe(7);
});
