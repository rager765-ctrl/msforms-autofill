import Papa from 'papaparse';
import type { FormSchema, RawRow } from '@msfa/shared';

export interface Sheet {
  fileName: string;
  columns: string[];
  rows: RawRow[];
}

export function parseCsv(file: File): Promise<Sheet> {
  return new Promise((resolve, reject) => {
    Papa.parse<RawRow>(file, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim(),
      complete: (res) => {
        const columns = (res.meta.fields ?? []).filter(Boolean);
        if (!columns.length) return reject(new Error('No header row found in that file'));
        resolve({ fileName: file.name, columns, rows: res.data });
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
