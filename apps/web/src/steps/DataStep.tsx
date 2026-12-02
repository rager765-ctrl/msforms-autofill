import { useState } from 'react';
import type { DateFormat, FormSchema, ValidateOptions } from '@msfa/shared';
import { download, parseCsv, templateCsv, type Sheet } from '../lib/csv.ts';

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
      props.onSheet(await parseCsv(file));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <section className="card">
      <h2>Your responses</h2>
      <p className="muted">
        One row per response, one column per question. Saving from Excel or Google Sheets as CSV works.{' '}
        <button className="link" onClick={() => download(`${props.form.title} template.csv`, templateCsv(props.form))}>
          Download a template
        </button>{' '}
        with the right headers.
      </p>

      <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}>
        <input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={(e) => onFile(e.target.files?.[0])} />
        {sheet ? <><strong>{sheet.fileName}</strong>: {sheet.rows.length} rows, {sheet.columns.length} columns. Drop another to replace.</> : 'Drop a CSV here or click to choose'}
      </label>
      {error && <p className="error">{error}</p>}

      <div className="grid2">
        <label>
          Multiple-choice separator
          <input value={vopts.multiSeparator} maxLength={3} onChange={(e) => props.onVopts({ ...vopts, multiSeparator: e.target.value || ';' })} />
          <span className="small muted">"English;Twi" ticks both.</span>
        </label>
        <label>
          Dates in my file look like
          <select value={vopts.csvDateFormat} onChange={(e) => props.onVopts({ ...vopts, csvDateFormat: e.target.value as DateFormat })}>
            <option value="D/M/YYYY">31/12/2024 (day first)</option>
            <option value="M/D/YYYY">12/31/2024 (month first)</option>
            <option value="YYYY-MM-DD">2024-12-31</option>
          </select>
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
