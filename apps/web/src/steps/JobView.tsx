import { useEffect, useState } from 'react';
import type { RowStatus } from '@msfa/shared';
import { api, screenshotUrl, type JobSummary } from '../api.ts';
import { download, toCsv } from '../lib/csv.ts';

const LABEL: Record<RowStatus, string> = { pending: 'Waiting', running: 'Filling…', done: 'Submitted', failed: 'Failed', skipped: 'Skipped' };

export function useJob(id: string) {
  const [job, setJob] = useState<JobSummary | null>(null);
  useEffect(() => {
    const es = new EventSource(`/api/jobs/${id}/events`);
    es.onmessage = (e) => setJob(JSON.parse(e.data));
    return () => es.close();
  }, [id]);
  return [job, setJob] as const;
}

export default function JobView({ id, onBack }: { id: string; onBack: () => void }) {
  const [job, setJob] = useJob(id);
  const [error, setError] = useState('');
  if (!job) return <section className="card">Loading…</section>;

  const count = (s: RowStatus) => job.results.filter((r) => r.status === s).length;
  const done = count('done');
  const failed = count('failed');
  const finished = done + failed + count('skipped');
  const pct = Math.round((finished / job.results.length) * 100);
  const sheetRow = (i: number) => job.sheetRows?.[i] ?? i + 1;
  const act = (a: 'pause' | 'resume' | 'cancel' | 'retry-failed') => api.control(id, a).then(setJob).catch((e) => setError(e.message));

  async function exportCsv() {
    const full = await api.getJob(id);
    const rows = full.results.map((r) => {
      const out: Record<string, unknown> = { row: full.sheetRows?.[r.index] ?? r.index + 1, status: r.status, attempts: r.attempts, error: r.error ?? '' };
      for (const q of full.form.questions) {
        const v = full.rows[r.index][q.id];
        out[q.title] = Array.isArray(v) ? v.join('; ') : v ?? '';
      }
      return out;
    });
    download(`results-${id}.csv`, toCsv(rows));
  }

  return (
    <section className="card">
      <button className="link" onClick={onBack}>← Back</button>
      <h2>{job.form.title}</h2>
      <p className="muted">Started {new Date(job.createdAt).toLocaleString()} · status: <b>{job.status}</b></p>
      <div className="progress"><div style={{ width: `${pct}%` }} /></div>
      <div className="stats">
        <div className="stat ok"><b>{done}</b> submitted</div>
        <div className={`stat ${failed ? 'bad' : ''}`}><b>{failed}</b> failed</div>
        <div className="stat"><b>{job.results.length - finished}</b> to go</div>
      </div>
      {job.error && <p className="error">{job.error}</p>}
      {error && <p className="error">{error}</p>}
      <div className="actions left">
        {job.status === 'running' && <button onClick={() => act('pause')}>Pause</button>}
        {job.status === 'paused' && <button className="primary" onClick={() => act('resume')}>Resume</button>}
        {(job.status === 'running' || job.status === 'paused') && <button onClick={() => act('cancel')}>Cancel</button>}
        {(failed > 0 || count('skipped') > 0) && job.status !== 'running' && <button onClick={() => act('retry-failed')}>Retry failed & skipped</button>}
        <button onClick={exportCsv}>Export results CSV</button>
      </div>
      <div className="scroll tall">
        <table>
          <thead><tr><th>{job.sheetRows ? 'Sheet row' : 'Row'}</th><th>Status</th><th>Tries</th><th>Details</th></tr></thead>
          <tbody>
            {job.results.map((r) => (
              <tr key={r.index} className={r.status}>
                <td>{sheetRow(r.index)}</td>
                <td><span className={`pill ${r.status}`}>{LABEL[r.status]}</span></td>
                <td>{r.attempts || ''}</td>
                <td className="small">
                  {r.error}
                  {r.screenshot && <> · <a href={screenshotUrl(r.screenshot)} target="_blank" rel="noreferrer">screenshot</a></>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
