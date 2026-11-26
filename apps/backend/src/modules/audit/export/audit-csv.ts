import type { AuditEntry } from '@shared/types';

type CsvValue = string | number | null | undefined;
export function csvCell(value: CsvValue): string {
  let text = String(value ?? '');
  // Spreadsheet applications must not evaluate user-controlled cell formulas.
  if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export function auditCsv(items: AuditEntry[]): string {
  const rows: CsvValue[][] = [
    [
      'Timestamp (UTC)',
      'Entry ID',
      'Actor ID',
      'Actor',
      'Action',
      'Target type',
      'Target ID',
      'Target name',
    ],
  ];
  for (const item of items)
    rows.push([
      item.createdAt,
      item.id,
      item.actorSnapshot?.id ?? item.actorId,
      item.actorSnapshot?.username ?? item.actor?.username,
      item.action,
      item.targetType,
      item.targetId,
      item.targetSnapshot?.name,
    ]);
  return (
    '\uFEFF' +
    rows.map((row) => row.map(csvCell).join(',')).join('\r\n') +
    '\r\n'
  );
}
