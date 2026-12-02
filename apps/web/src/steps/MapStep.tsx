import { useEffect, useMemo } from 'react';
import { autoMap, type FormSchema, type Mapping, type ValidateOptions } from '@msfa/shared';
import type { Sheet } from '../lib/csv.ts';
import { checkAll } from '../lib/answers.ts';

export default function MapStep(props: {
  form: FormSchema;
  sheet: Sheet;
  mapping: Mapping;
  onMapping: (m: Mapping) => void;
  vopts: ValidateOptions;
  onNext: () => void;
}) {
  const { form, sheet, mapping } = props;

  useEffect(() => {
    if (!Object.keys(mapping).length) props.onMapping(autoMap(form, sheet.columns));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const checked = useMemo(() => checkAll(form, sheet, mapping, props.vopts), [form, sheet, mapping, props.vopts]);
  const errors = checked.issues.filter((i) => i.level === 'error');
  const warnings = checked.issues.filter((i) => i.level === 'warning');
  const good = sheet.rows.length - checked.badRows.size;
  const titleOf = (id: string) => form.questions.find((q) => q.id === id)?.title ?? id;

  return (
    <section className="card">
      <h2>Match columns to questions</h2>
      <p className="muted">Matched automatically by name. Fix anything that's wrong.</p>
      <table>
        <thead><tr><th>Question</th><th>Column in your file</th></tr></thead>
        <tbody>
          {form.questions.map((q) => (
            <tr key={q.id}>
              <td>{q.title}{q.required && <span className="req"> *</span>}</td>
              <td>
                {q.type === 'unsupported' ? (
                  <span className="muted">Can't be filled automatically</span>
                ) : (
                  <select value={mapping[q.id] ?? ''} onChange={(e) => props.onMapping({ ...mapping, [q.id]: e.target.value || null })}>
                    <option value="">(leave blank)</option>
                    {sheet.columns.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Check</h3>
      <div className="stats">
        <div className="stat ok"><b>{good}</b> rows ready</div>
        <div className={`stat ${checked.badRows.size ? 'bad' : ''}`}><b>{checked.badRows.size}</b> rows with errors</div>
        <div className="stat"><b>{warnings.length}</b> warnings</div>
      </div>
      {checked.issues.length > 0 && (
        <div className="scroll issues">
          <table>
            <thead><tr><th>Row</th><th>Question</th><th>Problem</th></tr></thead>
            <tbody>
              {[...errors, ...warnings].slice(0, 200).map((i, k) => (
                <tr key={k} className={i.level}>
                  <td>{i.row + 2}</td>
                  <td>{titleOf(i.questionId)}</td>
                  <td>{i.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {checked.issues.length > 200 && <p className="small muted">…and {checked.issues.length - 200} more</p>}
        </div>
      )}
      <p className="small muted">Row numbers match your spreadsheet (row 1 is the header). Rows with errors are left out when you run.</p>
      <div className="actions"><button className="primary" disabled={!good} onClick={props.onNext}>Next: run</button></div>
    </section>
  );
}
