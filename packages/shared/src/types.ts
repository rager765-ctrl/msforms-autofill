/** Question kinds the filler knows how to answer. */
export type QuestionType =
  | 'text'
  | 'longText'
  | 'number'
  | 'choice'
  | 'multiChoice'
  | 'dropdown'
  | 'date'
  | 'rating'
  | 'unsupported';

export interface Question {
  /** Stable id: Microsoft's question id when known, otherwise derived from the title. */
  id: string;
  title: string;
  type: QuestionType;
  required: boolean;
  /** Choice / multi-choice / dropdown options, exactly as shown on the form. */
  options?: string[];
  /** Form has an "Other" free-text option. */
  allowOther?: boolean;
  /** Rating scale size (e.g. 5 or 10). */
  ratingMax?: number;
  /** Microsoft's raw type string, kept for debugging. */
  rawType?: string;
}

export interface FormSchema {
  url: string;
  formId?: string;
  title: string;
  questions: Question[];
  /** 'api' = parsed from the form's own runtime JSON, 'dom' = scraped from the page. */
  source: 'api' | 'dom';
  inspectedAt: string;
}

export type AnswerValue = string | string[];
/** questionId -> value (already normalised by buildAnswers). */
export type Answers = Record<string, AnswerValue>;
/** questionId -> CSV column name (null = leave blank). */
export type Mapping = Record<string, string | null>;
/** One raw CSV row: column name -> cell text. */
export type RawRow = Record<string, string>;

export type DateFormat = 'M/D/YYYY' | 'D/M/YYYY' | 'YYYY-MM-DD';

export interface ValidateOptions {
  /** Separator for multi-choice cells, e.g. "Red;Blue". */
  multiSeparator: string;
  /** How slashed dates in the CSV should be read (ISO dates are always accepted). */
  csvDateFormat: DateFormat;
}

export interface JobSettings {
  /** Pause between submissions, in ms. */
  delayMs: number;
  /** Extra attempts per row after a failure. */
  retries: number;
  /** Hide the browser window while running. */
  headless: boolean;
  /** Stop the whole job on the first row that fails all its attempts. */
  stopOnError: boolean;
  /** Format typed into Microsoft's date picker (matches the form's locale). */
  formDateFormat: DateFormat;
}

export const DEFAULT_SETTINGS: JobSettings = {
  delayMs: 3000,
  retries: 1,
  headless: false,
  stopOnError: false,
  formDateFormat: 'M/D/YYYY',
};

export type RowStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped';

export interface RowResult {
  index: number;
  status: RowStatus;
  attempts: number;
  error?: string;
  /** File name under /api/screenshots/. */
  screenshot?: string;
  finishedAt?: string;
}

export type JobStatus = 'running' | 'paused' | 'done' | 'cancelled' | 'failed';

export interface Job {
  id: string;
  createdAt: string;
  status: JobStatus;
  form: FormSchema;
  rows: Answers[];
  settings: JobSettings;
  results: RowResult[];
  /** Spreadsheet row number for each entry in rows (row 1 = header), for display. */
  sheetRows?: number[];
  error?: string;
}

export interface Issue {
  row: number;
  questionId: string;
  level: 'error' | 'warning';
  message: string;
}
