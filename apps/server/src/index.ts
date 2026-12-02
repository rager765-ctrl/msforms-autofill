import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import { DEFAULT_SETTINGS, type Answers, type FormSchema, type JobSettings } from '@msfa/shared';
import { assertFormUrl, config, HttpError, paths } from './config.ts';
import { closeBrowser, openLoginWindow, withPage } from './browser.ts';
import { inspectForm } from './msforms/inspect.ts';
import { fillForm } from './msforms/fill.ts';
import { control, createJob, getJob, listJobs, loadJobs, screenshot, subscribe } from './jobs.ts';

const app = Fastify({ logger: { level: 'info' }, bodyLimit: 20 * 1024 * 1024 });

app.setErrorHandler((err: Error, _req, reply) => {
  const status = err instanceof HttpError ? err.status : (err as { statusCode?: number }).statusCode ?? 500;
  if (status >= 500) app.log.error(err);
  reply.status(status).send({ error: err.message.split('\n')[0] });
});

const settingsOf = (s?: Partial<JobSettings>): JobSettings => ({ ...DEFAULT_SETTINGS, ...s });

app.get('/api/health', async () => ({ ok: true }));

app.post<{ Body: { url: string; headless?: boolean } }>('/api/inspect', async (req) => {
  const url = assertFormUrl(req.body.url).toString();
  return withPage(req.body.headless ?? true, (page) => inspectForm(page, url));
});

app.post<{ Body: { form: FormSchema; answers: Answers; settings?: Partial<JobSettings> } }>('/api/preview', async (req) => {
  assertFormUrl(req.body.form.url);
  const settings = settingsOf(req.body.settings);
  const shots: string[] = [];
  let error: string | undefined;
  await withPage(settings.headless, async (page) => {
    try {
      await fillForm(page, req.body.form, req.body.answers, {
        dryRun: true,
        settings,
        onSection: async (p, n) => {
          const s = await screenshot(p, `preview-s${n}`);
          if (s) shots.push(s);
        },
      });
    } catch (e) {
      error = (e as Error).message.split('\n')[0];
      const s = await screenshot(page, 'preview-error');
      if (s) shots.push(s);
    }
  });
  return { screenshots: shots, error };
});

app.post<{ Body: { form: FormSchema; rows: Answers[]; sheetRows?: number[]; settings?: Partial<JobSettings> } }>('/api/jobs', async (req) => {
  assertFormUrl(req.body.form.url);
  if (!req.body.rows?.length) throw new HttpError(400, 'No rows to submit');
  const { rows: _rows, ...job } = createJob(req.body.form, req.body.rows, settingsOf(req.body.settings), req.body.sheetRows);
  return job;
});

app.get('/api/jobs', async () => listJobs());

app.get<{ Params: { id: string } }>('/api/jobs/:id', async (req) => {
  const job = getJob(req.params.id);
  if (!job) throw new HttpError(404, 'Job not found');
  return job;
});

/** Live progress: sends the job (without row data) on every change. */
app.get<{ Params: { id: string } }>('/api/jobs/:id/events', (req, reply) => {
  const job = getJob(req.params.id);
  if (!job) return reply.status(404).send({ error: 'Job not found' });
  reply.hijack();
  reply.raw.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  const send = (j: typeof job) => {
    const { rows: _rows, ...rest } = j;
    reply.raw.write(`data: ${JSON.stringify(rest)}\n\n`);
  };
  send(job);
  const unsub = subscribe(job.id, send);
  const ping = setInterval(() => reply.raw.write(': ping\n\n'), 15_000);
  req.raw.on('close', () => {
    unsub();
    clearInterval(ping);
  });
});

app.post<{ Params: { id: string; action: string } }>('/api/jobs/:id/:action', async (req) => {
  const action = req.params.action;
  if (!['pause', 'resume', 'cancel', 'retry-failed'].includes(action)) throw new HttpError(404, 'Unknown action');
  const { rows: _rows, ...job } = control(req.params.id, action as 'pause');
  return job;
});

app.get<{ Params: { name: string } }>('/api/screenshots/:name', (req, reply) => {
  const name = path.basename(req.params.name);
  const file = path.join(paths.screenshots, name);
  if (!name.endsWith('.png') || !fs.existsSync(file)) return reply.status(404).send({ error: 'Not found' });
  return reply.type('image/png').send(fs.createReadStream(file));
});

app.post('/api/session/login', async () => {
  await openLoginWindow();
  return { ok: true, message: 'Sign in in the browser window that opened, then click "Done".' };
});

app.post('/api/session/close', async () => {
  await closeBrowser();
  return { ok: true };
});

loadJobs();
// Bound to localhost only: this app has no login and drives your signed-in browser.
await app.listen({ port: config.port, host: '127.0.0.1' });
