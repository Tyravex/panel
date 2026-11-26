import { AUDIT_EXPORT_LIMIT } from '@shared/types';
import type { Prisma } from '@prisma/client';
import { csvCell, auditCsv } from '../audit-csv';
import { AdminAuditService } from '../../admin-audit.service';

describe('Audit CSV export', () => {
  it.each(['=HYPERLINK("bad")', ' +1+2', '-1+2', '@SUM(1)', '\t=2+2', '\r=1'])(
    'neutralizes spreadsheet formulas: %j',
    (value) => expect(csvCell(value)).toMatch(/^"'/),
  );
  it('quotes commas, quotes and line breaks and starts with UTF-8 BOM', () => {
    expect(csvCell('Bot, "Test"\n')).toBe('"Bot, ""Test""\n"');
    expect(auditCsv([])).toMatch(/^\uFEFF/);
  });
  it('rejects oversized exports rather than silently truncating history', async () => {
    const findMany = jest
      .fn<Promise<unknown[]>, [Prisma.AdminAuditLogFindManyArgs]>()
      .mockResolvedValue(Array(AUDIT_EXPORT_LIMIT + 1).fill({}));
    const service = new AdminAuditService({
      adminAuditLog: { findMany },
    } as never);
    await expect(service.export({})).rejects.toThrow(
      'AUDIT_EXPORT_LIMIT_EXCEEDED',
    );
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: AUDIT_EXPORT_LIMIT + 1 }),
    );
    expect(findMany.mock.calls[0][0].select?.metadata).toBe(false);
    expect(findMany.mock.calls[0][0].select?.actor).toEqual({
      select: { id: true, username: true },
    });
  });
});
