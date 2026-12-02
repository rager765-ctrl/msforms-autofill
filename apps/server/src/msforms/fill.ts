import type { Locator, Page } from 'playwright';
import { formatDate, type Answers, type FormSchema, type JobSettings, type Question } from '@msfa/shared';
import { openFirstSection } from './inspect.ts';
import { SEL, THANK_YOU_TEXT } from './selectors.ts';
import { normTitle } from './titles.ts';

export interface FillOptions {
  /** Fill every section but don't press Submit. */
  dryRun: boolean;
  settings: JobSettings;
  /** Called after each section is filled (used for dry-run screenshots). */
  onSection?: (page: Page, section: number) => Promise<void>;
}

const MAX_SECTIONS = 30;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function findQuestion(schema: FormSchema, domTitle: string): Question | undefined {
  const t = normTitle(domTitle);
  return (
    schema.questions.find((q) => normTitle(q.title) === t) ??
    schema.questions.find((q) => {
      const n = normTitle(q.title);
      return n.length > 3 && (t.startsWith(n) || n.startsWith(t));
    })
  );
}

/** Tick a radio/checkbox by its accessible name, falling back to clicking its visible label. */
async function pick(item: Locator, role: 'radio' | 'checkbox', name: string | RegExp): Promise<boolean> {
  const byRole = item.getByRole(role, { name, exact: typeof name === 'string' }).first();
  if (await byRole.count()) {
    await byRole.click().catch(() => byRole.click({ force: true }));
    return true;
  }
  const label = item.locator('label', { hasText: name }).first();
  if (await label.count()) {
    await label.click();
    return true;
  }
  return false;
}

async function pickWithOther(item: Locator, q: Question, role: 'radio' | 'checkbox', value: string) {
  if (await pick(item, role, value)) return;
  if (q.allowOther && (await pick(item, role, /^other/i))) {
    await item.locator(SEL.otherTextInput).first().fill(value);
    return;
  }
  throw new Error(`Option "${value}" not found for "${q.title}"`);
}

async function fillQuestion(page: Page, item: Locator, q: Question, value: string | string[], settings: JobSettings) {
  const v = Array.isArray(value) ? value : [value];
  // A date box looks like a combobox, so older inspections may have called it a dropdown.
  const type = q.type === 'dropdown' && (await item.locator(SEL.dateInput).count()) ? 'date' : q.type;
  switch (type) {
    case 'text':
    case 'longText':
    case 'number':
      await item.locator(SEL.textInput).first().fill(v[0]);
      break;
    case 'date': {
      const input = item.locator(`${SEL.dateInput}, input`).first();
      await input.fill(formatDate(v[0], settings.formDateFormat));
      await input.press('Tab');
      // Close the calendar popup if it's still open so it doesn't cover the next question.
      if ((await input.getAttribute('aria-expanded')) === 'true') await page.keyboard.press('Escape');
      break;
    }
    case 'choice':
      await pickWithOther(item, q, 'radio', v[0]);
      break;
    case 'multiChoice':
      for (const opt of v) await pickWithOther(item, q, 'checkbox', opt);
      break;
    case 'rating':
      if (!(await pick(item, 'radio', new RegExp(`^\\s*${esc(v[0])}(\\s|$)`)))) {
        await item.locator('[role="radio"], input[type="radio"]').nth(Number(v[0]) - 1).click({ force: true });
      }
      break;
    case 'dropdown': {
      await item.locator(SEL.dropdownTrigger).first().click();
      const option = page.locator(SEL.dropdownOption).filter({ hasText: new RegExp(`^\\s*${esc(v[0])}\\s*$`, 'i') }).first();
      await option.waitFor({ state: 'visible', timeout: 5000 });
      await option.click();
      break;
    }
    case 'unsupported':
      break;
  }
}

async function readErrors(page: Page): Promise<string[]> {
  const errs = page.locator(`${SEL.questionItem} ${SEL.validationError}`);
  const texts = await errs.allInnerTexts().catch(() => [] as string[]);
  return texts.map((t) => t.trim()).filter(Boolean);
}

/** Fill one response. Resolves when submitted (or, for a dry run, when the last section is filled). */
export async function fillForm(page: Page, schema: FormSchema, answers: Answers, opts: FillOptions): Promise<void> {
  await page.goto(schema.url, { waitUntil: 'domcontentloaded' });
  await openFirstSection(page);
  const filled = new Set<string>();

  for (let section = 1; section <= MAX_SECTIONS; section++) {
    const items = await page.locator(SEL.questionItem).all();
    for (const item of items) {
      if (!(await item.isVisible())) continue;
      const titleEl = item.locator(SEL.questionTitle).first();
      const domTitle = (await titleEl.count()) ? await titleEl.innerText() : (await item.innerText()).split('\n')[0];
      const q = findQuestion(schema, domTitle);
      if (!q || filled.has(q.id)) continue;
      const value = answers[q.id];
      if (value === undefined || (Array.isArray(value) && !value.length)) continue;
      try {
        await fillQuestion(page, item, q, value, opts.settings);
      } catch (e) {
        throw new Error(`Couldn't fill "${q.title}": ${(e as Error).message.split('\n')[0]}`);
      }
      filled.add(q.id);
    }

    await opts.onSection?.(page, section);

    const next = page.locator(SEL.nextButton).first();
    if (await next.isVisible().catch(() => false)) {
      const before = (await page.locator(SEL.questionItem).allInnerTexts()).join('|');
      await next.click();
      await page
        .waitForFunction(
          ([sel, prev, errSel]) => {
            const now = [...document.querySelectorAll(sel)].map((e) => (e as HTMLElement).innerText).join('|');
            return now !== prev || document.querySelector(errSel);
          },
          [SEL.questionItem, before, `${SEL.questionItem} ${SEL.validationError}`] as const,
          { timeout: 15_000 },
        )
        .catch(() => {});
      const errors = await readErrors(page);
      if (errors.length) throw new Error(`Form rejected section ${section}: ${errors.join('; ')}`);
      continue;
    }

    if (opts.dryRun) return;

    const submit = page.locator(SEL.submitButton).first();
    if (!(await submit.isVisible().catch(() => false))) throw new Error('No Next or Submit button found');
    await submit.click();

    // Success = the thank-you element, or (once the questions are gone) thank-you wording on the page.
    const outcome = await page
      .waitForFunction(
        ([s, re]) => {
          if (document.querySelector(s.thankYou)) return 'ok';
          if (document.querySelector(`${s.questionItem} ${s.validationError}`)) return 'error';
          const formGone = !document.querySelector(s.questionItem) && !document.querySelector(s.submitButton);
          return formGone && new RegExp(re, 'i').test(document.body.innerText) ? 'ok' : false;
        },
        [SEL, THANK_YOU_TEXT.source] as const,
        { timeout: 30_000, polling: 250 },
      )
      .then((h) => h.jsonValue())
      .catch(() => 'timeout');

    if (outcome === 'ok') return;
    if (outcome === 'error') throw new Error(`Form rejected the response: ${(await readErrors(page)).join('; ')}`);
    throw new Error('Submitted, but no confirmation page appeared within 30s');
  }
  throw new Error(`Gave up after ${MAX_SECTIONS} sections`);
}
