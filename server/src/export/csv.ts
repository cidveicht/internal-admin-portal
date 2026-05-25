/**
 * CSV serializer. No external dep -- the rules we care about (quoting,
 * escaping double quotes, normalising newlines) are short enough to own.
 */
export function toCsv<T extends object>(
  rows: T[],
  columns: { key: keyof T; header: string }[],
): string {
  const lines: string[] = [];
  lines.push(columns.map(c => quote(c.header)).join(','));
  for (const row of rows) {
    lines.push(columns.map(c => quote(row[c.key])).join(','));
  }
  // Excel and Numbers both behave better with a BOM.
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function quote(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}
