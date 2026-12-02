import { useState } from 'react';
import type { FormSchema } from '@msfa/shared';
import { api } from '../api.ts';

const TYPE_LABEL: Record<string, string> = {
  text: 'Text', longText: 'Long text', number: 'Number', choice: 'Choice', multiChoice: 'Multiple choice',
  dropdown: 'Dropdown', date: 'Date', rating: 'Rating', unsupported: 'Not supported',
};

export default function FormStep(props: { form: FormSchema | null; onForm: (f: FormSchema) => void; onNext: () => void }) {
  const [url, setUrl] = useState(props.form?.url ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  async function read() {
    setBusy(true);
    setError('');
    try {
      props.onForm(await api.inspect(url.trim()));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function signIn() {
    setError('');
    try {
      await api.login();
      setSigningIn(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const form = props.form;
  return (
    <section className="card">
      <h2>Which form?</h2>
      <p className="muted">Paste the link you'd open to fill the form, e.g. https://forms.office.com/r/AbC123.</p>
      <div className="row">
        <input className="grow" value={url} placeholder="https://forms.office.com/…" onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && url && read()} />
        <button className="primary" disabled={!url || busy} onClick={read}>{busy ? 'Reading form…' : 'Read form'}</button>
      </div>
      {error && <p className="error">{error}</p>}

      <details className="signin" open={signingIn || /sign-in/i.test(error)}>
        <summary>Form only for people in your organisation?</summary>
        <p className="muted">
          Sign in once in the app's own browser window. The session is saved locally and reused for every submission.
        </p>
        {signingIn ? (
          <button onClick={async () => { await api.closeBrowser(); setSigningIn(false); }}>Done, I've signed in</button>
        ) : (
          <button onClick={signIn}>Sign in to Microsoft</button>
        )}
      </details>

      {form && (
        <>
          <h3>{form.title}</h3>
          <p className="muted">
            {form.questions.length} questions found
            {form.source === 'dom' && ' (read from the first page only; questions in later sections may be missing)'}.
          </p>
          <table>
            <thead><tr><th>#</th><th>Question</th><th>Type</th><th>Options</th></tr></thead>
            <tbody>
              {form.questions.map((q, i) => (
                <tr key={q.id} className={q.type === 'unsupported' ? 'dim' : ''}>
                  <td>{i + 1}</td>
                  <td>{q.title}{q.required && <span className="req"> *</span>}</td>
                  <td>{TYPE_LABEL[q.type]}{q.type === 'rating' && ` (1–${q.ratingMax})`}</td>
                  <td className="small">{q.options?.join(', ')}{q.allowOther && ', Other'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="actions"><button className="primary" onClick={props.onNext}>Next: add data</button></div>
        </>
      )}
    </section>
  );
}
