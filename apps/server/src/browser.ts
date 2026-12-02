import { chromium, type BrowserContext, type Page } from 'playwright';
import { config, paths } from './config.ts';

/**
 * One persistent Chromium profile is shared by everything, so a Microsoft sign-in done once
 * in the login window is reused by inspects, previews and jobs.
 */
let ctx: BrowserContext | null = null;
let ctxHeadless: boolean | null = null;
let lock: Promise<unknown> = Promise.resolve();

async function getContext(headless: boolean): Promise<BrowserContext> {
  if (ctx && ctxHeadless === headless) return ctx;
  if (ctx) await ctx.close().catch(() => {});
  const c = await chromium.launchPersistentContext(paths.profile, {
    headless,
    channel: config.browserChannel,
    viewport: { width: 1280, height: 900 },
  });
  c.on('close', () => {
    if (ctx === c) ctx = null;
  });
  ctx = c;
  ctxHeadless = headless;
  return c;
}

/** Run fn with a fresh tab. Calls are serialised so two tasks never fight over the browser. */
export function withPage<T>(headless: boolean, fn: (page: Page) => Promise<T>): Promise<T> {
  const run = lock.then(async () => {
    const page = await (await getContext(headless)).newPage();
    try {
      return await fn(page);
    } finally {
      await page.close().catch(() => {});
    }
  });
  lock = run.catch(() => {});
  return run;
}

/** Open a visible window on the Microsoft sign-in page; the session is saved in the profile. */
export async function openLoginWindow(): Promise<void> {
  await lock;
  const c = await getContext(false);
  const page = await c.newPage();
  await page.goto('https://forms.office.com/').catch(() => {});
  await page.bringToFront();
}

export async function closeBrowser(): Promise<void> {
  await lock;
  await ctx?.close().catch(() => {});
  ctx = null;
}
