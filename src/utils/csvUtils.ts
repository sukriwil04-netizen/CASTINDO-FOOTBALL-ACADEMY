/**
 * Safe CSV Serialization & Browser Download Utility for CASTINDO FOOTBALL ACADEMY
 * - Prevents RFC 4180 delimiter/quote breakage
 * - Neutralizes CSV formula injection (=, +, -, @, tab, CR)
 * - Prepends UTF-8 BOM (\uFEFF) so Microsoft Excel renders Indonesian & UTF-8 characters properly
 */

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const PURE_NEGATIVE_NUMBER_RE = /^-\d+(\.\d+)?$/;

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '""';
  }

  let str = String(value);

  // Neutralize spreadsheet formula triggers while preserving plain negative numbers (e.g. -5, -12.4)
  if (FORMULA_PREFIX_RE.test(str) && !PURE_NEGATIVE_NUMBER_RE.test(str.trim())) {
    str = `'${str}`;
  }

  // RFC 4180 double-quote escaping & always wrap cleanly
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildCsvContent(rows: unknown[][], includeBom = true): string {
  const body = rows
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
    .join('\r\n');
  return includeBom ? `\uFEFF${body}` : body;
}

export function downloadCsvFile(filename: string, rows: unknown[][]): void {
  const safeName = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  const csvString = buildCsvContent(rows, true);
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}
