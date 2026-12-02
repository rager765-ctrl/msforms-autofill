import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Answers, FormSchema, Job, JobSettings } from '@msfa/shared';
import { paths } from './config.ts';
import { withPage } from './browser.ts';
import { fillForm } from './msforms/fill.ts';

const jobs = new Map<string, Job>();
const listeners = new Map<string, Set<(job: Job) => void>>();
const running = new Set<string>();

const file = (id: string) => path.join(paths.jobs, `${id}.json`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function save(job: Job) {
  fs.writeFileSync(file(job.id), JSON.stringify(job, null, 2));
  for (const fn of listeners.get(job.id) ?? []) fn(job);
}

/** Load saved jobs on startup. Anything that was mid-run is paused so you can resume it. */
export function loadJobs() {
  for (const f of fs.readdirSync(paths.jobs).filter((f) => f.endsWith('.json'))) {
    try {
      const job: Job = JSON.parse(fs.readFileSync(path.join(paths.jobs, f), 'utf8'));
      if (job.status === 'running') {
        job.status = 'paused';
        job.results.forEach((r) => r.status === 'running' && (r.status = 'pending'));
      }
      jobs.set(job.id, job);
    } catch {
      /* skip corrupt file */
    }
  }
}

export const listJobs = () =>
  [...jobs.values()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ rows, ...j }) => ({ ...j, rowCount: rows.length }));

export const getJob = (id: string) => jobs.get(id);

export function subscribe(id: string, fn: (job: Job) => void): () => void {
  if (!listeners.has(id)) listeners.set(id, new Set());
  listeners.get(id)!.add(fn);
  return () => listeners.get(id)?.delete(fn);
}

export function createJob(form: FormSchema, rows: Answers[], settings: JobSettings, sheetRows?: number[]): Job {
  const job: Job = {
    id: crypto.randomUUID().slice(0, 8),
    createdAt: new Date().toISOString(),
    status: 'running',
    form,
    rows,
    settings,
    results: rows.map((_, index) => ({ index, status: 'pending', attempts: 0 })),
    sheetRows: sheetRows?.length === rows.length ? sheetRows : undefined,
  };
  jobs.set(job.id, job);
  save(job);
  void run(job);
  return job;
}

export async function screenshot(page: import('playwright').Page, label: string): Promise<string | undefined> {
  const name = `${Date.now()}-${label.replace(/[^a-z0-9-]/gi, '')}.png`;
  try {
    await page.screenshot({ path: path.join(paths.screenshots, name), fullPage: true });
    return name;
  } catch {
    return undefined;
  }
}

async function run(job: Job) {
  if (running.has(job.id)) return;
  running.add(job.id);
  try {
    let first = true;
    for (const result of job.results) {
      if (result.status !== 'pending') continue;
      if (job.status !== 'running') return; // paused or cancelled
      if (!first) await sleep(job.settings.delayMs);
      if (job.status !== 'running') return;
      first = false;

      result.status = 'running';
      save(job);
      while (result.status === 'running') {
        result.attempts++;
        try {
          await withPage(job.settings.headless, async (page) => {
            try {
              await fillForm(page, job.form, job.rows[result.index], { dryRun: false, settings: job.settings });
            } catch (e) {
              result.screenshot = await screenshot(page, `${job.id}-row${result.index + 1}`);
              throw e;
            }
          });
          result.status = 'done';
          result.error = undefined;
          result.screenshot = undefined;
        } catch (e) {
          result.error = (e as Error).message.split('\n')[0];
          if (result.attempts > job.settings.retries) result.status = 'failed';
          else save(job);
        }
      }
      result.finishedAt = new Date().toISOString();
      if (result.status === 'failed' && job.settings.stopOnError) {
        job.status = 'failed';
        job.error = `Stopped at row ${result.index + 1}: ${result.error}`;
      }
      save(job);
    }
    if (job.status === 'running') {
      job.status = 'done';
      save(job);
    }
  } finally {
    running.delete(job.id);
  }
}

export function control(id: string, action: 'pause' | 'resume' | 'cancel' | 'retry-failed'): Job {
  const job = jobs.get(id);
  if (!job) throw new Error('Job not found');
  if (action === 'pause' && job.status === 'running') job.status = 'paused';
  if (action === 'cancel' && (job.status === 'running' || job.status === 'paused')) {
    job.status = 'cancelled';
    job.results.forEach((r) => r.status === 'pending' && (r.status = 'skipped'));
  }
  if (action === 'resume' && job.status === 'paused') job.status = 'running';
  if (action === 'retry-failed') {
    job.results.forEach((r) => {
      if (r.status === 'failed' || r.status === 'skipped') Object.assign(r, { status: 'pending', attempts: 0, error: undefined });
    });
    job.status = 'running';
    job.error = undefined;
  }
  save(job);
  if (job.status === 'running') void run(job);
  return job;
}
