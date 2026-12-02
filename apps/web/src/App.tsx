import { useState } from 'react';
import { DEFAULT_SETTINGS, type FormSchema, type JobSettings, type Mapping, type ValidateOptions } from '@msfa/shared';
import type { Sheet } from './lib/csv.ts';
import FormStep from './steps/FormStep.tsx';
import DataStep from './steps/DataStep.tsx';
import MapStep from './steps/MapStep.tsx';
import RunStep from './steps/RunStep.tsx';
import JobView from './steps/JobView.tsx';
import History from './steps/History.tsx';

const STEPS = ['Form', 'Data', 'Match & check', 'Run'] as const;

export default function App() {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormSchema | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [mapping, setMapping] = useState<Mapping>({});
  const [vopts, setVopts] = useState<ValidateOptions>({ multiSeparator: ';', csvDateFormat: 'D/M/YYYY' });
  const [settings, setSettings] = useState<JobSettings>(DEFAULT_SETTINGS);
  const [jobId, setJobId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const canOpen = [true, !!form, !!form && !!sheet, !!form && !!sheet];

  const main = jobId ? (
    <JobView id={jobId} onBack={() => setJobId(null)} />
  ) : showHistory ? (
    <History onOpen={(id) => { setShowHistory(false); setJobId(id); }} />
  ) : (
    <>
      <ol className="stepper">
        {STEPS.map((s, i) => (
          <li key={s} className={i === step ? 'active' : i < step ? 'done' : ''}>
            <button disabled={!canOpen[i]} onClick={() => setStep(i)}>
              <span className="num">{i + 1}</span> {s}
            </button>
          </li>
        ))}
      </ol>
      {step === 0 && <FormStep form={form} onForm={(f) => { setForm(f); setMapping({}); }} onNext={() => setStep(1)} />}
      {step === 1 && form && (
        <DataStep form={form} sheet={sheet} onSheet={(s) => { setSheet(s); setMapping({}); }} vopts={vopts} onVopts={setVopts} onNext={() => setStep(2)} />
      )}
      {step === 2 && form && sheet && (
        <MapStep form={form} sheet={sheet} mapping={mapping} onMapping={setMapping} vopts={vopts} onNext={() => setStep(3)} />
      )}
      {step === 3 && form && sheet && (
        <RunStep form={form} sheet={sheet} mapping={mapping} vopts={vopts} settings={settings} onSettings={setSettings} onStarted={setJobId} />
      )}
    </>
  );

  return (
    <div className="app">
      <header>
        <h1>MS Forms Autofill</h1>
        <nav>
          <button className="link" onClick={() => { setJobId(null); setShowHistory(false); }}>New run</button>
          <button className="link" onClick={() => { setJobId(null); setShowHistory(true); }}>History</button>
        </nav>
      </header>
      <main>{main}</main>
    </div>
  );
}
