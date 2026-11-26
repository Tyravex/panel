import { parseAuditQuery } from '../audit-query';

describe('Audit filter contract', () => {
  it('includes legacy dotted plugin events in canonical action searches', () => {
    expect(parseAuditQuery({ action: 'PLUGIN_UNINSTALLED' }).where).toEqual({
      AND: [{ action: { in: ['PLUGIN_UNINSTALLED', 'plugin.uninstalled'] } }],
    });
    expect(parseAuditQuery({ action: 'plugin.uninstalled' }).where).toEqual(
      parseAuditQuery({ action: 'PLUGIN_UNINSTALLED' }).where,
    );
  });
  it('combines module, actor, object and exclusive date range without overwriting conditions', () => {
    const result = parseAuditQuery({
      page: '3',
      limit: '100',
      module: 'services',
      actorQuery: 'Staff',
      targetId: 'Minecraft',
      from: '2026-11-01T00:00:00Z',
      to: '2026-11-27T00:00:00Z',
    });
    expect(result).toMatchObject({ page: 3, limit: 100 });
    expect(result.where.AND).toHaveLength(4);
    expect(JSON.stringify(result.where)).toContain('usernameSearch');
    expect(JSON.stringify(result.where)).toContain('nameSearch');
    expect(JSON.stringify(result.where)).toContain('2026-11-27T00:00:00.000Z');
  });
  it('searches immutable actor IDs after account removal', () => {
    expect(parseAuditQuery({ actorQuery: '37' }).where).toEqual({
      AND: [
        {
          OR: [
            { actorId: 37 },
            { actorSnapshot: { path: ['id'], equals: 37 } },
          ],
        },
      ],
    });
  });
  it('rejects nonexistent calendar dates instead of normalizing them into another month', () => {
    expect(() => parseAuditQuery({ from: '2026-02-30T00:00:00Z' })).toThrow(
      'INVALID_AUDIT_DATE',
    );
  });
  it.each([
    { limit: '1000' },
    { page: '-1' },
    { module: 'unknown' },
    { from: 'yesterday' },
    { from: '2026-11-27T00:00:00Z', to: '2026-11-26T00:00:00Z' },
    { actorQuery: 'x'.repeat(101) },
    { targetId: 'x'.repeat(129) },
    { action: 'x;DROP TABLE' },
    { limit: ['20', '100'] },
    { sql: 'select 1' },
  ])('rejects invalid or unbounded query %j', (query) => {
    expect(() => parseAuditQuery(query as never)).toThrow();
  });
});
