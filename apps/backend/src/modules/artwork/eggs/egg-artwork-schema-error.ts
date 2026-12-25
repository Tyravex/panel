export function isArtworkTargetConstraintError(error: unknown): boolean {
  const pending: unknown[] = [error];
  const visited = new Set<object>();
  let checkViolation = false;
  let artworkConstraint = false;
  while (pending.length && visited.size < 20) {
    const value = pending.pop();
    if (!value || typeof value !== 'object' || visited.has(value)) continue;
    visited.add(value);
    const item = value as Record<string, unknown>;
    checkViolation ||= item.code === '23514' || item.originalCode === '23514';
    artworkConstraint ||= [
      item.constraint,
      item.message,
      item.originalMessage,
    ].some(
      (text) =>
        typeof text === 'string' && /\bArtworkChoice_target_check\b/.test(text),
    );
    pending.push(item.cause, item.meta, item.driverAdapterError);
  }
  return checkViolation && artworkConstraint;
}
