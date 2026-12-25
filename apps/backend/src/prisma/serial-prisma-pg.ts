import { PrismaPg } from '@prisma/adapter-pg';

type Adapter = Awaited<ReturnType<PrismaPg['connect']>>;
export type PgTransaction = Awaited<ReturnType<Adapter['startTransaction']>>;

/** Prisma 7.10 can fan out relation reads on one transaction's pinned connection.
 * Queue only that connection's operations; the pool and other transactions stay parallel.
 * Revisit this compatibility layer when upstream prisma/orm#30925 is resolved.
 */
export function serializeTransaction(
  transaction: PgTransaction,
): PgTransaction {
  let tail = Promise.resolve();
  const enqueue = <T>(operation: () => Promise<T>): Promise<T> => {
    const result = tail.then(operation);
    // A failed statement must still allow the engine's rollback to reach the driver.
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
  const query = transaction.queryRaw.bind(transaction);
  const execute = transaction.executeRaw.bind(transaction);
  const commit = transaction.commit.bind(transaction);
  const rollback = transaction.rollback.bind(transaction);
  transaction.queryRaw = (input) => enqueue(() => query(input));
  transaction.executeRaw = (input) => enqueue(() => execute(input));
  transaction.commit = () => enqueue(commit);
  transaction.rollback = () => enqueue(rollback);
  // Keep the original instance: savepoint methods delegate to its queued executeRaw.
  return transaction;
}

export class SerialPrismaPg extends PrismaPg {
  override async connect() {
    const adapter = await super.connect();
    const start = adapter.startTransaction.bind(adapter);
    adapter.startTransaction = async (isolation) =>
      serializeTransaction(await start(isolation));
    return adapter;
  }
}
