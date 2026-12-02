/**
 * End-to-end test of the Microsoft Forms adapter against a local mock form
 * (test/fixtures/mock-form.html). Run with: npm test -w apps/server
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'msfa-test-'));
process.env.ALLOW_LOCAL_FORMS = '1';

const { withPage, closeBrowser } = await import('../src/browser.ts');
const { inspectForm } = await import('../src/msforms/inspect.ts');
const { fillForm } = await import('../src/msforms/fill.ts');
const { DEFAULT_SETTINGS } = await import('@msfa/shared');

const fixtures = path.join(import.meta.dirname, 'fixtures');
const submissions: any[] = [];
let base = '';

const server = http.createServer((req, res) => {
  if (req.url?.startsWith('/Pages/ResponsePage.aspx')) {
    res.setHeader('content-type', 'text/html');
    return res.end(fs.readFileSync(path.join(fixtures, 'mock-form.html')));
  }
  if (req.url?.includes('runtimeForms')) {
    res.setHeader('content-type', 'application/json');
    return res.end(fs.readFileSync(path.join(fixtures, 'mock-api.json')));
  }
  if (req.url === '/submit') {
    let body = '';
    req.on('data', (c) => (body += c));
    return req.on('end', () => {
      submissions.push(JSON.parse(body));
      res.end('{}');
    });
  }
  res.statusCode = 404;
  res.end();
});

before(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => {
  await closeBrowser();
  server.close();
});

const settings = { ...DEFAULT_SETTINGS, headless: true, formDateFormat: 'M/D/YYYY' as const };

test('inspect reads the runtime API when the form loads it', async () => {
  const schema = await withPage(true, (p) => inspectForm(p, `${base}/Pages/ResponsePage.aspx?id=mock&api=1`));
  assert.equal(schema.source, 'api');
  assert.equal(schema.title, 'Mock Student Survey');
  assert.deepEqual(
    schema.questions.map((q) => q.type),
    ['text', 'choice', 'multiChoice', 'date', 'rating', 'dropdown', 'longText', 'unsupported'],
  );
  assert.equal(schema.questions[2].allowOther, true);
});

test('inspect falls back to scraping the first section', async () => {
  const schema = await withPage(true, (p) => inspectForm(p, `${base}/Pages/ResponsePage.aspx?id=mock`));
  assert.equal(schema.source, 'dom');
  assert.deepEqual(
    schema.questions.map((q) => [q.title.replace(/\s+/g, ' '), q.type, q.required]),
    [
      ['1. Full name *', 'text', true],
      ['2. Favourite colour', 'choice', false],
      ['3. Languages spoken', 'multiChoice', false],
    ],
  );
});

test('fills both sections and submits, including "Other", rating and dropdown', async () => {
  const schema = await withPage(true, (p) => inspectForm(p, `${base}/Pages/ResponsePage.aspx?id=mock&api=1`));
  await withPage(true, (p) =>
    fillForm(
      p,
      schema,
      { rName: 'Ama Mensah', rColor: 'Blue', rLangs: ['English', 'Ga'], rDob: '2001-03-09', rRate: '4', rLevel: '300', rComments: 'Great\nclass' },
      { dryRun: false, settings },
    ),
  );
  assert.deepEqual(submissions.at(-1), {
    name: 'Ama Mensah', color: 'Blue', langs: ['English', 'Other'], other: 'Ga',
    dob: '3/9/2001', rating: '4', level: '300', comments: 'Great\nclass',
  });
});

test('reports the form\'s validation error when a required answer is missing', async () => {
  const schema = await withPage(true, (p) => inspectForm(p, `${base}/Pages/ResponsePage.aspx?id=mock&api=1`));
  const count = submissions.length;
  await assert.rejects(
    withPage(true, (p) => fillForm(p, schema, { rColor: 'Red' }, { dryRun: false, settings })),
    /required/,
  );
  assert.equal(submissions.length, count);
});

test('dry run fills every section but never submits', async () => {
  const schema = await withPage(true, (p) => inspectForm(p, `${base}/Pages/ResponsePage.aspx?id=mock&api=1`));
  const count = submissions.length;
  const sections: number[] = [];
  await withPage(true, (p) =>
    fillForm(p, schema, { rName: 'Kofi' }, { dryRun: true, settings, onSection: async (_p, n) => void sections.push(n) }),
  );
  assert.deepEqual(sections, [1, 2]);
  assert.equal(submissions.length, count);
});
