import type { RawRow } from '@msfa/shared';

/** A cell as spreadsheet readers return it. */
export type Cell = string | number | boolean | Date | null | undefined;

export interface Table {
  columns: string[];
  rows: RawRow[];
  /** Spreadsheet row number (1-based, as Excel shows it) of each entry in rows. */
  rowNumbers: number[];
}

/** Excel stores dates as midnight UTC; keep only the calendar date, as ISO (always accepted by the checker). */
function cellText(v: Cell): string {
  if (v == null) return '';
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return '';
    const p = (n: number) => String(n).padStart(2, '0');
    return `${v.getUTCFullYear()}-${p(v.getUTCMonth() + 1)}-${p(v.getUTCDate())}`;
  }
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return String(v).trim();
}

/**
 * Turn a 2-D grid into header + rows. The first non-empty row is the header; columns with no
 * header are dropped, repeated headers get " (2)", " (3)"…, and blank rows are skipped.
 */
export function gridToTable(grid: Cell[][]): Table {
  const start = grid.findIndex((r) => r.some((c) => cellText(c) !== ''));
  if (start === -1) return { columns: [], rows: [], rowNumbers: [] };

  const seen = new Map<string, number>();
  const header: (string | null)[] = grid[start].map((c) => {
    const name = cellText(c).replace(/\s+/g, ' ');
    if (!name) return null;
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return n === 1 ? name : `${name} (${n})`;
  });
  const columns = header.filter((h): h is string => h !== null);

  const rows: RawRow[] = [];
  const rowNumbers: number[] = [];
  for (let k = start + 1; k < grid.length; k++) {
    const r = grid[k];
    const row: RawRow = {};
    let any = false;
    header.forEach((h, i) => {
      if (h === null) return;
      row[h] = cellText(r[i]);
      if (row[h]) any = true;
    });
    if (any) {
      rows.push(row);
      rowNumbers.push(k + 1);
    }
  }
  return { columns, rows, rowNumbers };
}
