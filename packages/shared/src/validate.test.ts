import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoMap, buildAnswers, formatDate, parseDate } from './validate.ts';
import type { FormSchema } from './types.ts';

const schema: FormSchema = {
  url: 'x', title: 'T', source: 'dom', inspectedAt: '',
  questions: [
    { id: 'name', title: 'Full name', type: 'text', required: true },
    { id: 'color', title: 'Favourite colour', type: 'choice', required: false, options: ['Red', 'Blue'] },
    { id: 'langs', title: 'Languages', type: 'multiChoice', required: false, options: ['English', 'Twi'], allowOther: true },
    { id: 'dob', title: 'Date of birth', type: 'date', required: false },
    { id: 'rate', title: 'Rating', type: 'rating', required: false, ratingMax: 5 },
  ],
};
const opts = { multiSeparator: ';', csvDateFormat: 'D/M/YYYY' as const };

test('autoMap matches headers to titles', () => {
  const m = autoMap(schema, ['full name', 'Colour', 'Languages', 'DOB']);
  assert.equal(m.name, 'full name');
  assert.equal(m.color, 'Colour');
  assert.equal(m.langs, 'Languages');
});

test('dates', () => {
  assert.equal(parseDate('2024-02-29', 'M/D/YYYY'), '2024-02-29');
  assert.equal(parseDate('31/12/2024', 'D/M/YYYY'), '2024-12-31');
  assert.equal(parseDate('31/12/2024', 'M/D/YYYY'), null);
  assert.equal(formatDate('2024-12-31', 'M/D/YYYY'), '12/31/2024');
});

test('buildAnswers normalises and reports issues', () => {
  const mapping = { name: 'n', color: 'c', langs: 'l', dob: 'd', rate: 'r' };
  const ok = buildAnswers(schema, mapping, { n: 'Ama', c: 'blue', l: 'english; Ga', d: '1/2/2000', r: '4' }, 0, opts);
  assert.deepEqual(ok.answers, { name: 'Ama', color: 'Blue', langs: ['English', 'Ga'], dob: '2000-02-01', rate: '4' });
  assert.deepEqual(ok.issues.map((i) => i.level), ['warning']);

  const bad = buildAnswers(schema, mapping, { n: '', c: 'Green', l: '', d: 'soon', r: '9' }, 1, opts);
  assert.equal(bad.issues.filter((i) => i.level === 'error').length, 4);
});
