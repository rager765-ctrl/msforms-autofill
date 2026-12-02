import Papa from 'papaparse';
import type { FormSchema, RawRow } from '@msfa/shared';

import { readWorkbook, type WorkbookSheet } from './excel.ts';
import { gridToTable } from './table.ts';

export interface Sheet {
  fileName: string;
  columns: string[];
  rows: RawRow[];
  /** Spreadsheet row number of each entry in rows. */
  rowNumbers: number[];
  /** For Excel files: every sheet in the workbook, and which one is in use. */
  workbook?: { sheets: WorkbookSheet[]; active: string };
}

export const ACCEPT = '.csv,.tsv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Read a CSV or Excel file. For workbooks, the first sheet that has data is selected. */
export async function parseFile(file: File): Promise<Sheet> {
  const ext = file.name.toLowerCase().split('.').pop();
  if (ext === 'xls') throw new Error('Old .xls files aren\'t supported. In Excel, use File → Save As → Excel Workbook (.xlsx).');
  if (ext !== 'xlsx') return parseCsv(file);

  const sheets = await readWorkbook(file);
  const first = sheets.find((s) => s.columns.length && s.rows.length) ?? sheets.find((s) => s.columns.length);
  if (!first) throw new Error('No header row found in any sheet of that workbook');
  return selectSheet({ fileName: file.name, columns: [], rows: [], rowNumbers: [], workbook: { sheets, active: first.name } }, first.name);
}

/** Switch to another sheet of the same workbook. */
export function selectSheet(sheet: Sheet, name: string): Sheet {
  const s = sheet.workbook?.sheets.find((x) => x.name === name);
  if (!s) return sheet;
  return { ...sheet, columns: s.columns, rows: s.rows, rowNumbers: s.rowNumbers, workbook: { ...sheet.workbook!, active: name } };
}

/** CSV goes through the same grid → table step as Excel, so blank rows and row numbers behave alike. */
function parseCsv(file: File): Promise<Sheet> {
  return new Promise((resolve, reject) => {
    Papa.parse<string[]>(file, {
      header: false,
      skipEmptyLines: false,
      complete: (res) => {
        const table = gridToTable(res.data);
        if (!table.columns.length) return reject(new Error('No header row found in that file'));
        resolve({ fileName: file.name, ...table });
      },
      error: reject,
    });
  });
}

export function download(fileName: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName });
  a.click();
  URL.revokeObjectURL(url);
}

/** A CSV with one column per fillable question, ready to fill in a spreadsheet. */
export function templateCsv(form: FormSchema): string {
  const fields = form.questions.filter((q) => q.type !== 'unsupported').map((q) => q.title);
  return Papa.unparse({ fields, data: [] });
}

export const toCsv = (rows: Record<string, unknown>[]) => Papa.unparse(rows);
