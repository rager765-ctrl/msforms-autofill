import fs from 'node:fs/promises';
import path from 'node:path';
import type { Page } from 'playwright';
import type { FormSchema, Question, QuestionType } from '@msfa/shared';
import { HttpError, paths } from '../config.ts';
import { LOGIN_HOSTS, RUNTIME_API, SEL } from './selectors.ts';
import { slug } from './titles.ts';

const stripHtml = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

function parseInfo(v: unknown): Record<string, any> {
  if (!v) return {};
  if (typeof v === 'object') return v as Record<string, any>;
  try {
    return JSON.parse(String(v));
  } catch {
    return {};
  }
}

/** Convert Microsoft's runtime JSON into our schema. Unknown shapes return null so we fall back to the DOM. */
export function parseRuntimeJson(json: any, url: string): FormSchema | null {
  const form = json?.form ?? json;
  const raw: any[] | undefined = form?.questions;
  if (!Array.isArray(raw) || raw.length === 0) return null;

  const questions: Question[] = [];
  for (const q of [...raw].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
    const rawType = String(q.type ?? '');
    if (/SectionHeader/i.test(rawType)) continue;
    const info = parseInfo(q.questionInfo);
    const title = stripHtml(String(q.title ?? q.formsProRTQuestionTitle ?? ''));
    const choices: string[] = (info.Choices ?? q.choices ?? [])
      .map((c: any) => stripHtml(String(c.Description ?? c.description ?? c.FormsProDisplayRTText ?? '')))
      .filter(Boolean);

    let type: QuestionType = 'unsupported';
    const extra: Partial<Question> = {};
    if (/TextField/i.test(rawType)) {
      type = info.Multiline ? 'longText' : info.Restriction || info.QuestionRestriction ? 'number' : 'text';
    } else if (/Question\.Choice$/i.test(rawType)) {
      // ChoiceType: 1 = single, 2 = multiple, 3 = dropdown
      type = info.ChoiceType === 2 ? 'multiChoice' : info.ChoiceType === 3 ? 'dropdown' : 'choice';
      extra.options = choices;
      extra.allowOther = Boolean(info.AllowOtherAnswer);
    } else if (/DateTime/i.test(rawType)) {
      type = 'date';
    } else if (/Question\.Rating$/i.test(rawType)) {
      type = 'rating';
      extra.ratingMax = Number(info.Length ?? info.length ?? 5);
    }
    questions.push({ id: String(q.id ?? slug(title)), title, type, required: Boolean(q.required), rawType, ...extra });
  }
  return {
    url,
    formId: form.id,
    title: stripHtml(String(form.title ?? 'Untitled form')),
    questions,
    source: 'api',
    inspectedAt: new Date().toISOString(),
  };
}

interface DomDump {
  title: string;
  questions: { title: string; required: boolean; kind: string; options: string[]; html: string }[];
}

/**
 * Runs inside the browser. Kept as plain JS text so the TypeScript loader can't inject
 * helpers (like esbuild's __name) that don't exist in the page.
 */
const SCRAPE_SCRIPT = `function (S) {
  function txt(el) { return ((el && el.textContent) || '').replace(/\\s+/g, ' ').trim(); }
  function labelOf(input) {
    return input.getAttribute('aria-label') || txt(input.closest('label')) || input.value || '';
  }
  var items = Array.from(document.querySelectorAll(S.questionItem)).filter(function (el) { return el.getClientRects().length > 0; });
  return {
    title: txt(document.querySelector(S.formTitle)) || document.title,
    questions: items.map(function (item) {
      var title = txt(item.querySelector(S.questionTitle)) || txt(item).slice(0, 120);
      var required = !!item.querySelector(S.requiredMarker) || !!item.querySelector('[aria-required="true"]');
      var radios = Array.from(item.querySelectorAll('input[type="radio"], [role="radio"]'));
      var checks = Array.from(item.querySelectorAll('input[type="checkbox"], [role="checkbox"]'));
      var kind = 'text', options = [];
      if (checks.length) { kind = 'multiChoice'; options = checks.map(labelOf); }
      else if (radios.length) {
        options = radios.map(labelOf);
        kind = options.every(function (o) { return /^\\d+(\\s|$)/.test(o); }) ? 'rating' : 'choice';
      }
      else if (item.querySelector(S.dateInput)) kind = 'date';
      else if (item.querySelector(S.dropdownTrigger)) kind = 'dropdown';
      else if (item.querySelector('textarea')) kind = 'longText';
      else if (item.querySelector('input[type="number"]')) kind = 'number';
      else if (!item.querySelector('input')) kind = 'unsupported';
      return { title: title, required: required, kind: kind, options: options, html: item.outerHTML.slice(0, 4000) };
    })
  };
}`;

/** Fallback: read questions from the page itself (first section only). */
async function scrapeDom(page: Page, url: string): Promise<FormSchema> {
  const data: DomDump = await page.evaluate(`(${SCRAPE_SCRIPT})(${JSON.stringify(SEL)})`);

  await fs.writeFile(path.join(paths.debug, 'last-dom.json'), JSON.stringify(data, null, 2));

  return {
    url,
    title: data.title,
    source: 'dom',
    inspectedAt: new Date().toISOString(),
    questions: data.questions.map((q, i) => {
      const type = q.kind as QuestionType;
      const base: Question = { id: `${i + 1}-${slug(q.title)}`, title: q.title, type, required: q.required };
      if (type === 'choice' || type === 'multiChoice') {
        base.options = q.options.filter((o) => !/^other$/i.test(o));
        base.allowOther = q.options.some((o) => /^other$/i.test(o));
      }
      if (type === 'rating') base.ratingMax = q.options.length;
      return base;
    }),
  };
}

/** Open the form, read its questions, and return a schema. */
export async function inspectForm(page: Page, url: string): Promise<FormSchema> {
  let apiJson: any = null;
  page.on('response', async (res) => {
    if (RUNTIME_API.test(res.url()) && res.ok()) {
      try {
        apiJson = await res.json();
      } catch {
        /* not JSON */
      }
    }
  });

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await openFirstSection(page);

  let schema: FormSchema | null = null;
  if (apiJson) {
    await fs.writeFile(path.join(paths.debug, 'last-api.json'), JSON.stringify(apiJson, null, 2));
    schema = parseRuntimeJson(apiJson, url);
  }
  return schema ?? (await scrapeDom(page, url));
}

/** Wait for the first question to appear, clicking "Start" on cover pages and detecting sign-in walls. */
export async function openFirstSection(page: Page): Promise<void> {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    if (LOGIN_HOSTS.test(page.url())) {
      throw new HttpError(401, 'This form requires a Microsoft sign-in. Click "Sign in to Microsoft" in the app first.');
    }
    if (await page.locator(SEL.questionItem).first().isVisible().catch(() => false)) return;
    const start = page.locator(SEL.startButton).first();
    if (await start.isVisible().catch(() => false)) await start.click();
    await page.waitForTimeout(500);
  }
  throw new HttpError(504, 'Timed out waiting for the form questions to load. Is the link correct and the form open?');
}
