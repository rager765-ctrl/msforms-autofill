import type { Answers, DateFormat, FormSchema, Issue, Mapping, Question, RawRow, ValidateOptions } from './types.ts';

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Guess a column for each question by comparing header text to question titles. */
export function autoMap(schema: FormSchema, columns: string[]): Mapping {
  const mapping: Mapping = {};
  const used = new Set<string>();
  for (const q of schema.questions) {
    const t = norm(q.title);
    const exact = columns.find((c) => !used.has(c) && norm(c) === t);
    const partial = columns.find((c) => !used.has(c) && norm(c).length > 2 && (t.includes(norm(c)) || norm(c).includes(t)));
    const col = exact ?? partial ?? null;
    if (col) used.add(col);
    mapping[q.id] = q.type === 'unsupported' ? null : col;
  }
  return mapping;
}

/** Parse a CSV date into ISO YYYY-MM-DD, or null if it can't be read. */
export function parseDate(input: string, fmt: DateFormat): string | null {
  const s = input.trim();
  let y: number, m: number, d: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  const slashed = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (iso) [y, m, d] = [+iso[1], +iso[2], +iso[3]];
  else if (slashed && fmt !== 'YYYY-MM-DD') {
    const [a, b] = [+slashed[1], +slashed[2]];
    y = +slashed[3];
    [m, d] = fmt === 'M/D/YYYY' ? [a, b] : [b, a];
  } else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Format an ISO date the way the form's date picker expects it to be typed. */
export function formatDate(iso: string, fmt: DateFormat): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (fmt === 'YYYY-MM-DD') return iso;
  return fmt === 'M/D/YYYY' ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
}

function matchOption(q: Question, value: string): string | null {
  const opts = q.options ?? [];
  if (!opts.length) return value.trim(); // options unknown (e.g. dropdown read from the page): pass through
  return opts.find((o) => o === value) ?? opts.find((o) => norm(o) === norm(value)) ?? null;
}

/** Turn one CSV row into normalised answers, collecting problems along the way. */
export function buildAnswers(
  schema: FormSchema,
  mapping: Mapping,
  row: RawRow,
  rowIndex: number,
  opts: ValidateOptions,
): { answers: Answers; issues: Issue[] } {
  const answers: Answers = {};
  const issues: Issue[] = [];
  const err = (q: Question, message: string, level: Issue['level'] = 'error') =>
    issues.push({ row: rowIndex, questionId: q.id, level, message });

  for (const q of schema.questions) {
    const col = mapping[q.id];
    const raw = col ? (row[col] ?? '').trim() : '';
    if (!raw) {
      if (q.required) err(q, q.type === 'unsupported' ? `"${q.title}" is required but can't be filled automatically` : `"${q.title}" is required but empty`);
      continue;
    }
    switch (q.type) {
      case 'text':
      case 'longText':
        answers[q.id] = raw;
        break;
      case 'number':
        if (!Number.isFinite(Number(raw))) err(q, `"${raw}" is not a number`);
        else answers[q.id] = raw;
        break;
      case 'choice':
      case 'dropdown': {
        const m = matchOption(q, raw);
        if (m) answers[q.id] = m;
        else if (q.allowOther) {
          answers[q.id] = raw;
          err(q, `"${raw}" isn't a listed option; it will go in "Other"`, 'warning');
        } else err(q, `"${raw}" isn't one of: ${(q.options ?? []).join(', ')}`);
        break;
      }
      case 'multiChoice': {
        const parts = raw.split(opts.multiSeparator).map((p) => p.trim()).filter(Boolean);
        const out: string[] = [];
        for (const p of parts) {
          const m = matchOption(q, p);
          if (m) out.push(m);
          else if (q.allowOther) {
            out.push(p);
            err(q, `"${p}" isn't a listed option; it will go in "Other"`, 'warning');
          } else err(q, `"${p}" isn't one of: ${(q.options ?? []).join(', ')}`);
        }
        if (out.length) answers[q.id] = out;
        break;
      }
      case 'date': {
        const iso = parseDate(raw, opts.csvDateFormat);
        if (iso) answers[q.id] = iso;
        else err(q, `"${raw}" isn't a valid date (use YYYY-MM-DD or ${opts.csvDateFormat})`);
        break;
      }
      case 'rating': {
        const n = Number(raw);
        const max = q.ratingMax ?? 5;
        if (!Number.isInteger(n) || n < 1 || n > max) err(q, `rating must be a whole number 1-${max}`);
        else answers[q.id] = String(n);
        break;
      }
      case 'unsupported':
        err(q, `"${q.title}" can't be filled automatically; it will be skipped`, 'warning');
        break;
    }
  }
  return { answers, issues };
}
