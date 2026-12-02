import { useState } from 'react';
import type { DateFormat, FormSchema, ValidateOptions } from '@msfa/shared';
import { ACCEPT, download, parseFile, templateCsv, selectSheet, type Sheet } from '../lib/csv.ts';

export default function DataStep(props: {
  form: FormSchema;
  sheet: Sheet | null;
  onSheet: (s: Sheet) => void;
  vopts: ValidateOptions;
  onVopts: (v: ValidateOptions) => void;
  onNext: () => void;
}) {
  const [error, setError] = useState('');
  const { sheet, vopts } = props;

  async function onFile(file?: File) {
    if (!file) return;
    setError('');
    try {
      props.onSheet(await parseFile(file));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <section className="card">
      <h2>Your responses</h2>
      <p className="muted">
        One row per response, one column per question, with the question names in the first row. CSV or Excel (.xlsx).{' '}
        <button className="link" onClick={() => download(`${props.form.title} template.csv`, templateCsv(props.form))}>
          Download a template
        </button>{' '}
        with the right headers.
      </p>

      <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}>
        <input type="file" accept={ACCEPT} onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
        {sheet ? <><strong>{sheet.fileName}</strong>: {sheet.rows.length} rows, {sheet.columns.length} columns. Drop another to replace.</> : 'Drop a CSV or Excel file here, or click to choose'}
      </label>
      {error && <p className="error">{error}</p>}

      {sheet?.workbook && sheet.workbook.sheets.length > 1 && (
        <label className="sheetpick">
          Sheet
          <select value={sheet.workbook.active} onChange={(e) => props.onSheet(selectSheet(sheet, e.target.value))}>
            {sheet.workbook.sheets.map((s) => (
              <option key={s.name} value={s.name}>{s.name} ({s.rows.length} rows)</option>
            ))}
          </select>
        </label>
      )}

      <div className="grid2">
        <label>
          Multiple-choice separator
          <input value={vopts.multiSeparator} maxLength={3} onChange={(e) => props.onVopts({ ...vopts, multiSeparator: e.target.value || ';' })} />
          <span className="small muted">"English;Twi" ticks both.</span>
        </label>
        <label>
          Text dates in my file look like
          <select value={vopts.csvDateFormat} onChange={(e) => props.onVopts({ ...vopts, csvDateFormat: e.target.value as DateFormat })}>
            <option value="D/M/YYYY">31/12/2024 (day first)</option>
            <option value="M/D/YYYY">12/31/2024 (month first)</option>
            <option value="YYYY-MM-DD">2024-12-31</option>
          </select>
          <span className="small muted">Cells formatted as dates in Excel are read correctly either way.</span>
        </label>
      </div>

      {sheet && (
        <>
          <h3>First rows</h3>
          <div className="scroll">
            <table>
              <thead><tr>{sheet.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {sheet.rows.slice(0, 5).map((r, i) => (
                  <tr key={i}>{sheet.columns.map((c) => <td key={c}>{r[c]}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions"><button className="primary" onClick={props.onNext}>Next: match columns</button></div>
        </>
      )}
    </section>
  );
}
