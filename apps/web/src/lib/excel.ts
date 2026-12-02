import { gridToTable, type Table } from './table.ts';

export interface WorkbookSheet extends Table {
  name: string;
}

/** Read every sheet of an .xlsx file. The reader library is loaded only when needed. */
export async function readWorkbook(file: File): Promise<WorkbookSheet[]> {
  const { default: readXlsxFile } = await import('read-excel-file/browser');
  let sheets;
  try {
    // Keep numbers exactly as written in the file (e.g. "4", not 4.0000001).
    sheets = await readXlsxFile(file, { parseNumber: (s: string) => s });
  } catch {
    throw new Error(`Couldn't read "${file.name}" as an Excel workbook. Is it a valid .xlsx file?`);
  }
  return sheets.map((s) => ({ name: s.sheet, ...gridToTable(s.data) }));
}
