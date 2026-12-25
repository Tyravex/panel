/** Model asynchronous dependencies while preserving immediate fixture side effects. */
export function asyncFixture<Args extends unknown[], Result>(
  callback: (...args: Args) => Result,
): (...args: Args) => Promise<Awaited<Result>> {
  return (...args) =>
    new Promise<Awaited<Result>>((resolve) => {
      // The native resolver adopts thenables and captures thrown exceptions.
      resolve(callback(...args) as Awaited<Result>);
    });
}
