import { useMemo, useState } from 'react';
import type { DateFormat, FormSchema, JobSettings, Mapping, ValidateOptions } from '@msfa/shared';
import { api, screenshotUrl } from '../api.ts';
import type { Sheet } from '../lib/csv.ts';
import { checkAll } from '../lib/answers.ts';

export default function RunStep(props: {
  form: FormSchema;
  sheet: Sheet;
  mapping: Mapping;
  vopts: ValidateOptions;
  settings: JobSettings;
  onSettings: (s: JobSettings) => void;
  onStarted: (jobId: string) => void;
}) {
  const { form, settings } = props;
  const checked = useMemo(() => checkAll(form, props.sheet, props.mapping, props.vopts), [form, props.sheet, props.mapping, props.vopts]);
  const rows = checked.answers.filter((_, i) => !checked.badRows.has(i));
  const sheetRows = checked.answers.map((_, i) => i).filter((i) => !checked.badRows.has(i)).map((i) => i + 2);
  const [preview, setPreview] = useState<{ screenshots: string[]; error?: string } | null>(null);
  const [busy, setBusy] = useState<'' | 'preview' | 'start'>('');
  const [error, setError] = useState('');
  const set = (patch: Partial<JobSettings>) => props.onSettings({ ...settings, ...patch });

  async function dryRun() {
    setBusy('preview');
    setError('');
    setPreview(null);
    try {
      setPreview(await api.preview(form, rows[0], settings));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }

  async function start() {
    if (!confirm(`Submit ${rows.length} responses to "${form.title}"? Submitted responses can't be undone from here.`)) return;
    setBusy('start');
    setError('');
    try {
      props.onStarted((await api.createJob(form, rows, sheetRows, settings)).id);
    } catch (e) {
      setError((e as Error).message);
      setBusy('');
    }
  }

  return (
    <section className="card">
      <h2>Run</h2>
      <p>
        <b>{rows.length}</b> responses will be submitted
        {checked.badRows.size > 0 && <span className="muted"> ({checked.badRows.size} {checked.badRows.size === 1 ? 'row' : 'rows'} with errors left out)</span>}.
      </p>

      <div className="grid2">
        <label>
          Wait between submissions (seconds)
          <input type="number" min={0} step={0.5} value={settings.delayMs / 1000} onChange={(e) => set({ delayMs: Math.max(0, Number(e.target.value) * 1000) })} />
        </label>
        <label>
          Retries per row
          <input type="number" min={0} max={5} value={settings.retries} onChange={(e) => set({ retries: Math.max(0, Number(e.target.value)) })} />
        </label>
        <label>
          The form's date picker uses
          <select value={settings.formDateFormat} onChange={(e) => set({ formDateFormat: e.target.value as DateFormat })}>
            <option value="M/D/YYYY">M/D/YYYY (US)</option>
            <option value="D/M/YYYY">D/M/YYYY (UK, GH…)</option>
            <option value="YYYY-MM-DD">YYYY-MM-DD</option>
          </select>
          <span className="small muted">Check the placeholder in the form's date box.</span>
        </label>
        <div className="checks">
          <label className="check"><input type="checkbox" checked={!settings.headless} onChange={(e) => set({ headless: !e.target.checked })} /> Show the browser while it works</label>
          <label className="check"><input type="checkbox" checked={settings.stopOnError} onChange={(e) => set({ stopOnError: e.target.checked })} /> Stop at the first failed row</label>
        </div>
      </div>

      <div className="actions">
        <button disabled={!rows.length || !!busy} onClick={dryRun}>{busy === 'preview' ? 'Filling…' : 'Dry run first row'}</button>
        <button className="primary" disabled={!rows.length || !!busy} onClick={start}>{busy === 'start' ? 'Starting…' : `Submit ${rows.length} responses`}</button>
      </div>
      <p className="small muted">The dry run fills every section of the form with your first row, then stops without submitting.</p>
      {error && <p className="error">{error}</p>}

      {preview && (
        <div className="preview">
          {preview.error ? <p className="error">Dry run stopped: {preview.error}</p> : <p className="okmsg">Dry run filled every section. Check the screenshots.</p>}
          {preview.screenshots.map((s, i) => (
            <figure key={s}>
              <figcaption>{preview.error && i === preview.screenshots.length - 1 ? 'Where it stopped' : `Section ${i + 1}`}</figcaption>
              <a href={screenshotUrl(s)} target="_blank" rel="noreferrer"><img src={screenshotUrl(s)} alt={`Section ${i + 1}`} /></a>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}
