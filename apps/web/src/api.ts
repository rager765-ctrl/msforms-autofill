import type { Answers, FormSchema, Job, JobSettings } from '@msfa/shared';

export type JobSummary = Omit<Job, 'rows'> & { rowCount?: number };

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  inspect: (url: string) => call<FormSchema>('POST', '/api/inspect', { url }),
  preview: (form: FormSchema, answers: Answers, settings: JobSettings) =>
    call<{ screenshots: string[]; error?: string }>('POST', '/api/preview', { form, answers, settings }),
  createJob: (form: FormSchema, rows: Answers[], sheetRows: number[], settings: JobSettings) =>
    call<JobSummary>('POST', '/api/jobs', { form, rows, sheetRows, settings }),
  listJobs: () => call<JobSummary[]>('GET', '/api/jobs'),
  getJob: (id: string) => call<Job>('GET', `/api/jobs/${id}`),
  control: (id: string, action: 'pause' | 'resume' | 'cancel' | 'retry-failed') =>
    call<JobSummary>('POST', `/api/jobs/${id}/${action}`),
  login: () => call<{ message: string }>('POST', '/api/session/login'),
  closeBrowser: () => call('POST', '/api/session/close'),
};

export const screenshotUrl = (name: string) => `/api/screenshots/${encodeURIComponent(name)}`;
