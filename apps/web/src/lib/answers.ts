import { buildAnswers, type Answers, type FormSchema, type Issue, type Mapping, type ValidateOptions } from '@msfa/shared';
import type { Sheet } from './csv.ts';

export interface Checked {
  answers: Answers[];
  issues: Issue[];
  /** Row indexes (0-based, in the sheet) with at least one error. */
  badRows: Set<number>;
}

export function checkAll(form: FormSchema, sheet: Sheet, mapping: Mapping, vopts: ValidateOptions): Checked {
  const answers: Answers[] = [];
  const issues: Issue[] = [];
  const badRows = new Set<number>();
  sheet.rows.forEach((row, i) => {
    const r = buildAnswers(form, mapping, row, i, vopts);
    answers.push(r.answers);
    issues.push(...r.issues);
    if (r.issues.some((x) => x.level === 'error')) badRows.add(i);
  });
  return { answers, issues, badRows };
}
