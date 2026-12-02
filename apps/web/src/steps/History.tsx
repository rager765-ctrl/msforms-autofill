import { useEffect, useState } from 'react';
import { api, type JobSummary } from '../api.ts';

export default function History({ onOpen }: { onOpen: (id: string) => void }) {
  const [jobs, setJobs] = useState<JobSummary[] | null>(null);
  useEffect(() => void api.listJobs().then(setJobs), []);
  if (!jobs) return <section className="card">Loading…</section>;
  return (
    <section className="card">
      <h2>Past runs</h2>
      {!jobs.length && <p className="muted">Nothing yet.</p>}
      <table>
        <tbody>
          {jobs.map((j) => {
            const done = j.results.filter((r) => r.status === 'done').length;
            const failed = j.results.filter((r) => r.status === 'failed').length;
            return (
              <tr key={j.id} className="clickable" onClick={() => onOpen(j.id)}>
                <td>{j.form.title}</td>
                <td className="small muted">{new Date(j.createdAt).toLocaleString()}</td>
                <td>{done}/{j.results.length} submitted{failed ? `, ${failed} failed` : ''}</td>
                <td><span className={`pill ${j.status}`}>{j.status}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
