import { BadRequestException } from '@nestjs/common';

/** Bound list queries before passing user input to Prisma. */
export function administrationQuery(
  input: Record<string, unknown>,
  extra: string[] = [],
) {
  if (
    Object.keys(input).some(
      (key) => !['page', 'search', 'nodeId', ...extra].includes(key),
    )
  )
    throw new BadRequestException('NETWORK_INVALID_INPUT');
  const page = input.page === undefined ? 1 : Number(input.page);
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 100000 ||
    (input.page !== undefined &&
      (typeof input.page !== 'string' || !/^\d+$/.test(input.page)))
  )
    throw new BadRequestException('NETWORK_INVALID_INPUT');
  for (const field of ['search', 'nodeId', ...extra]) {
    if (
      input[field] !== undefined &&
      (typeof input[field] !== 'string' || String(input[field]).length > 100)
    )
      throw new BadRequestException('NETWORK_INVALID_INPUT');
  }
  return {
    page,
    pageSize: 20,
    skip: (page - 1) * 20,
    search: typeof input.search === 'string' ? input.search.trim() : '',
    nodeId: typeof input.nodeId === 'string' ? input.nodeId : '',
  };
}
