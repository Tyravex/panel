import { serializeTransaction, type PgTransaction } from '../serial-prisma-pg';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}
const query = { sql: 'SELECT 1', args: [], argTypes: [] };
const result = { columnTypes: [], columnNames: [], rows: [] };
function fixture() {
  const driver = {
    queryRaw: jest
      .fn<Promise<typeof result>, [typeof query]>()
      .mockResolvedValue(result),
    executeRaw: jest.fn<Promise<number>, [typeof query]>().mockResolvedValue(1),
    commit: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
    rollback: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
  };
  // Retain original spies: the adapter deliberately replaces the instance methods.
  const calls = { ...driver };
  const tx = serializeTransaction(driver as unknown as PgTransaction);
  return { tx, calls };
}

it('waits for prior statements before executing another query and releasing the transaction', async () => {
  const { tx, calls } = fixture(),
    gate = deferred(),
    started = deferred();
  calls.queryRaw.mockImplementationOnce(async () => {
    started.resolve();
    await gate.promise;
    return result;
  });
  const first = tx.queryRaw(query),
    second = tx.executeRaw(query),
    commit = tx.commit();
  await started.promise;
  expect(calls.executeRaw).not.toHaveBeenCalled();
  expect(calls.commit).not.toHaveBeenCalled();
  gate.resolve();
  await expect(first).resolves.toEqual(result);
  await expect(second).resolves.toBe(1);
  await commit;
  expect(calls.executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
    calls.commit.mock.invocationCallOrder[0],
  );
});

it('propagates the statement error while allowing rollback to complete', async () => {
  const { tx, calls } = fixture();
  const failure = new Error('Fixture query failure');
  calls.queryRaw.mockRejectedValueOnce(failure);
  const statement = tx.queryRaw(query),
    rollback = tx.rollback();
  await expect(statement).rejects.toBe(failure);
  await rollback;
  expect(calls.rollback).toHaveBeenCalledTimes(1);
  expect(calls.commit).not.toHaveBeenCalled();
});

it('does not make separate transactions wait on each other', async () => {
  const first = fixture(),
    second = fixture(),
    gate = deferred();
  first.calls.queryRaw.mockImplementationOnce(async () => {
    await gate.promise;
    return result;
  });
  const held = first.tx.queryRaw(query);
  try {
    await expect(second.tx.queryRaw(query)).resolves.toEqual(result);
  } finally {
    gate.resolve();
    await held;
  }
});
